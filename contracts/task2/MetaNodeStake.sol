// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/access/AccessControl.sol";

/**
 * @title MetaNodeStake
 * @dev 优化的质押合约，支持多池质押和奖励分配
 */
contract MetaNodeStake is AccessControl {
    using SafeERC20 for IERC20;
    
    // 角色定义
    bytes32 public constant ADMIN_ROLE = keccak256("admin_role");
    uint256 public constant nativeCurrency_PID = 0; // 原生币（ETH）池ID

    // 质押池结构
    struct Pool {
        address stTokenAddress;      // 质押代币地址（address(0)表示原生币）
        uint256 poolWeight;          // 池权重，用于奖励分配
        uint256 lastRewardBlock;     // 最后奖励区块
        uint256 accMetaNodePerST;    // 累计每单位质押代币的奖励（精度1e18）
        uint256 stTokenAmount;       // 池中总质押量
        uint256 minDepositAmount;    // 最小质押数量
        uint256 unstakeLockedBlocks; // 解锁等待区块数
    }

    // 用户信息结构
    struct User {
        uint256 stAmount;            // 用户质押数量
        uint256 finishedMetaNode;    // 已结算的奖励
        uint256 pendingMetaNode;     // 待领取的奖励
        uint256 lastUnstakeTime;     // 最后解押时间（区块号）
        uint256 unstakeAmount;       // 解押中的数量
    }

    // 基础参数
    uint256 public startBlock;       // 开始区块
    uint256 public endBlock;         // 结束区块
    uint256 public MetaNodePerBlock; // 每区块奖励数量

    IERC20 public MetaNode;          // 奖励代币
    uint256 public totalPoolWeight;  // 总池权重
    Pool[] public pool;              // 质押池数组
    
    // 用户映射：poolId => userAddress => User
    mapping(uint256 => mapping(address => User)) public user;

    // 事件定义
    event Deposit(address indexed user, uint256 indexed poolId, uint256 amount);
    event Claim(address indexed user, uint256 indexed poolId, uint256 MetaNodeReward);
    event Unstake(address indexed user, uint256 indexed poolId, uint256 amount);

    /**
     * @dev 构造函数
     * @param _MetaNode 奖励代币地址
     * @param _startBlock 开始区块
     * @param _endBlock 结束区块
     * @param _MetaNodePerBlock 每区块奖励数量
     */
    constructor(
        IERC20 _MetaNode,
        uint256 _startBlock,
        uint256 _endBlock,
        uint256 _MetaNodePerBlock
    ) {
        require(_startBlock <= _endBlock && _MetaNodePerBlock > 0, "invalid parameters");

        // 设置管理员角色
        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
        _grantRole(ADMIN_ROLE, msg.sender);

        // 初始化参数
        MetaNode = _MetaNode;
        startBlock = _startBlock;
        endBlock = _endBlock;
        MetaNodePerBlock = _MetaNodePerBlock;
    }

    /**
     * @dev 检查池ID是否有效
     */
    modifier checkPid(uint256 _pid) {
        require(_pid < pool.length, "invalid pid");
        _;
    }

    /**
     * @dev 添加新的质押池（仅管理员）
     * @param _stTokenAddress 质押代币地址
     * @param _poolWeight 池权重
     * @param _minDepositAmount 最小质押数量
     * @param _unstakeLockedBlocks 解锁等待区块数
     */
    function addPool(
        address _stTokenAddress, 
        uint256 _poolWeight, 
        uint256 _minDepositAmount, 
        uint256 _unstakeLockedBlocks
    ) public onlyRole(ADMIN_ROLE) {
        // 第一个池必须是原生币池，后续池不能是原生币
        if (pool.length > 0) {
            require(_stTokenAddress != address(0x0), "invalid staking token address");
        } else {
            require(_stTokenAddress == address(0x0), "invalid staking token address");
        }
        
        require(_unstakeLockedBlocks > 0, "invalid withdraw locked blocks");

        // 计算最后奖励区块
        uint256 lastRewardBlock = block.number > startBlock ? block.number : startBlock;
        totalPoolWeight += _poolWeight;

        // 创建新池
        pool.push(Pool({
            stTokenAddress: _stTokenAddress,
            poolWeight: _poolWeight,
            lastRewardBlock: lastRewardBlock,
            accMetaNodePerST: 0,
            stTokenAmount: 0,
            minDepositAmount: _minDepositAmount,
            unstakeLockedBlocks: _unstakeLockedBlocks
        }));
    }

    /**
     * @dev 质押原生币（ETH）
     */
    function depositnativeCurrency() public payable {
        Pool storage pool_ = pool[nativeCurrency_PID];
        require(pool_.stTokenAddress == address(0x0), "invalid staking token address");
        require(msg.value >= pool_.minDepositAmount, "deposit amount is too small");

        _deposit(nativeCurrency_PID, msg.value);
    }

    /**
     * @dev 质押ERC20代币
     * @param _pid 池ID
     * @param _amount 质押数量
     */
    function deposit(uint256 _pid, uint256 _amount) public checkPid(_pid) {
        require(_pid != 0, "deposit not support nativeCurrency staking");
        Pool storage pool_ = pool[_pid];
        require(_amount >= pool_.minDepositAmount, "deposit amount is too small");

        if(_amount > 0) {
            // 转移代币到合约
            IERC20(pool_.stTokenAddress).safeTransferFrom(msg.sender, address(this), _amount);
        }

        _deposit(_pid, _amount);
    }

    /**
     * @dev 内部质押逻辑
     * @param _pid 池ID
     * @param _amount 质押数量
     */
    function _deposit(uint256 _pid, uint256 _amount) internal {
        Pool storage pool_ = pool[_pid];
        User storage user_ = user[_pid][msg.sender];

        // 更新池状态
        updatePool(_pid);

        // 计算待领取奖励
        if (user_.stAmount > 0) {
            uint256 pendingMetaNode_ = user_.stAmount * pool_.accMetaNodePerST / (1 ether) - user_.finishedMetaNode;
            if(pendingMetaNode_ > 0) {
                user_.pendingMetaNode += pendingMetaNode_;
            }
        }

        // 更新用户质押数量
        if(_amount > 0) {
            user_.stAmount += _amount;
        }

        // 更新池总质押量
        pool_.stTokenAmount += _amount;
        // 更新用户已结算奖励
        user_.finishedMetaNode = user_.stAmount * pool_.accMetaNodePerST / (1 ether);

        emit Deposit(msg.sender, _pid, _amount);
    }

    /**
     * @dev 申请解押
     * @param _pid 池ID
     * @param _amount 解押数量
     */
    function unstake(uint256 _pid, uint256 _amount) public checkPid(_pid) {
        Pool storage pool_ = pool[_pid];
        User storage user_ = user[_pid][msg.sender];

        require(user_.stAmount >= _amount, "Not enough staking token balance");
        require(user_.unstakeAmount == 0, "Previous unstake not completed");

        updatePool(_pid);

        // 计算待领取奖励
        uint256 pendingMetaNode_ = user_.stAmount * pool_.accMetaNodePerST / (1 ether) - user_.finishedMetaNode;
        if(pendingMetaNode_ > 0) {
            user_.pendingMetaNode += pendingMetaNode_;
        }

        if(_amount > 0) {
            // 更新用户状态
            user_.stAmount -= _amount;
            user_.unstakeAmount = _amount;
            user_.lastUnstakeTime = block.number;
        }

        // 更新池状态
        pool_.stTokenAmount -= _amount;
        user_.finishedMetaNode = user_.stAmount * pool_.accMetaNodePerST / (1 ether);

        emit Unstake(msg.sender, _pid, _amount);
    }

    /**
     * @dev 提取已解锁的代币
     * @param _pid 池ID
     */
    function withdraw(uint256 _pid) public checkPid(_pid) {
        Pool storage pool_ = pool[_pid];
        User storage user_ = user[_pid][msg.sender];

        require(user_.unstakeAmount > 0, "No unstake amount");
        require(block.number >= user_.lastUnstakeTime + pool_.unstakeLockedBlocks, "Lock period not ended");

        uint256 amount = user_.unstakeAmount;
        user_.unstakeAmount = 0;

        // 根据代币类型进行转账
        if (pool_.stTokenAddress == address(0x0)) {
            payable(msg.sender).transfer(amount);
        } else {
            IERC20(pool_.stTokenAddress).safeTransfer(msg.sender, amount);
        }
    }

    /**
     * @dev 领取奖励
     * @param _pid 池ID
     */
    function claim(uint256 _pid) public checkPid(_pid) {
        Pool storage pool_ = pool[_pid];
        User storage user_ = user[_pid][msg.sender];

        updatePool(_pid);

        // 计算总待领取奖励
        uint256 pendingMetaNode_ = user_.stAmount * pool_.accMetaNodePerST / (1 ether) - user_.finishedMetaNode + user_.pendingMetaNode;

        if(pendingMetaNode_ > 0) {
            user_.pendingMetaNode = 0;

             // 添加奖励上限检查
            uint256 contractBalance = MetaNode.balanceOf(address(this));
            require(contractBalance >= pendingMetaNode_, "Insufficient reward tokens in contract");

            _safeMetaNodeTransfer(msg.sender, pendingMetaNode_);
        }

        // 更新用户已结算奖励
        user_.finishedMetaNode = user_.stAmount * pool_.accMetaNodePerST / (1 ether);

        emit Claim(msg.sender, _pid, pendingMetaNode_);
    }

    /**
     * @dev 更新池奖励信息
     * @param _pid 池ID
     */
    function updatePool(uint256 _pid) public checkPid(_pid) {
        Pool storage pool_ = pool[_pid];

        if (block.number <= pool_.lastRewardBlock) {
            return;
        }

        uint256 stSupply = pool_.stTokenAmount;
        if (stSupply == 0) {
            pool_.lastRewardBlock = block.number;
            return;
        }

        // 计算奖励乘数
        uint256 multiplier = getMultiplier(pool_.lastRewardBlock, block.number);
        // 计算本池应得奖励
        uint256 totalMetaNode = multiplier * pool_.poolWeight / totalPoolWeight;

        // 添加奖励上限检查
        uint256 contractBalance = MetaNode.balanceOf(address(this));
        if (totalMetaNode > contractBalance) {
            totalMetaNode = contractBalance;
        }
        uint256 MetaNodeReward = totalMetaNode * (1 ether) / stSupply;
        pool_.accMetaNodePerST += MetaNodeReward;
        pool_.lastRewardBlock = block.number;
    }

    /**
     * @dev 计算两个区块间的奖励乘数
     * @param _from 起始区块
     * @param _to 结束区块
     * @return multiplier 奖励乘数
     */
    function getMultiplier(uint256 _from, uint256 _to) public view returns(uint256 multiplier) {
        require(_from <= _to, "invalid block range");
        
        // 调整区块范围在有效区间内
        if (_from < startBlock) {_from = startBlock;}
        if (_to > endBlock) {_to = endBlock;}
        require(_from <= _to, "end block must be greater than start block");
        
        multiplier = (_to - _from) * MetaNodePerBlock;
    }

    /**
     * @dev 安全转移奖励代币
     * @param _to 接收地址
     * @param _amount 转移数量
     */
    function _safeMetaNodeTransfer(address _to, uint256 _amount) internal {
        uint256 MetaNodeBal = MetaNode.balanceOf(address(this));

        // 如果合约余额不足，转移全部余额
        if (_amount > MetaNodeBal) {
            MetaNode.transfer(_to, MetaNodeBal);
        } else {
            MetaNode.transfer(_to, _amount);
        }
    }

    /**
     * @dev 获取池数量
     * @return 池总数
     */
    function poolLength() external view returns(uint256) {
        return pool.length;
    }

    /**
     * @dev 查询用户待领取奖励
     * @param _pid 池ID
     * @param _user 用户地址
     * @return 待领取奖励数量
     */
    function pendingMetaNode(uint256 _pid, address _user) external checkPid(_pid) view returns(uint256) {
        Pool storage pool_ = pool[_pid];
        User storage user_ = user[_pid][_user];
        uint256 accMetaNodePerST = pool_.accMetaNodePerST;
        uint256 stSupply = pool_.stTokenAmount;

        // 如果区块已更新且有质押，计算新增奖励
        if (block.number > pool_.lastRewardBlock && stSupply != 0) {
            uint256 multiplier = getMultiplier(pool_.lastRewardBlock, block.number);
            uint256 MetaNodeForPool = multiplier * pool_.poolWeight / totalPoolWeight;
            accMetaNodePerST += MetaNodeForPool * (1 ether) / stSupply;
        }

        return user_.stAmount * accMetaNodePerST / (1 ether) - user_.finishedMetaNode + user_.pendingMetaNode;
    }

    /**
     * @dev 查询用户可提取数量
     * @param _pid 池ID
     * @param _user 用户地址
     * @return 可提取数量
     */
    function withdrawableAmount(uint256 _pid, address _user) public checkPid(_pid) view returns(uint256) {
        User storage user_ = user[_pid][_user];
        Pool storage pool_ = pool[_pid];
        
        if (user_.unstakeAmount == 0) return 0;
        if (block.number < user_.lastUnstakeTime + pool_.unstakeLockedBlocks) return 0;
        
        return user_.unstakeAmount;
    }

    /**
     * @dev 接收原生币的回退函数
     */
    receive() external payable {}
}