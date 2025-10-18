// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

contract SHIBStyleToken is ERC20, Ownable {
    
    // 代币税相关变量
    uint256 public taxFee = 5; // 5% 交易税
    address public taxWallet;
    address public liquidityPool;

     // 交易限制相关变量
    uint256 public maxTransactionAmount;
    uint256 public maxHoldingAmount;
    uint256 public cooldownTime = 5 minutes;
    
    
    // 映射记录
    mapping(address => bool) public excludedFromTax;
    mapping(address => bool) public excludedFromLimit;
    mapping(address => uint256) public lastTransactionTime;

     // 交易对地址
    address public uniswapPair;

    // 事件
    event TaxDistributed(uint256 amount);
    event LiquidityAdded(uint256 tokenAmount, uint256 ethAmount);

    constructor(
        string memory name,
        string memory symbol,
        uint256 totalSupply,
        address _taxWallet,
        address _liquidityPool
     ) ERC20(name, symbol) Ownable() {  // 添加 Ownable() 构造函数调用
        uint256 tokenAmount = totalSupply * 10 ** decimals();
        _mint(msg.sender, tokenAmount);
        taxWallet = _taxWallet;
        liquidityPool = _liquidityPool;

        // 设置交易限制（总供应量的1%）
        maxTransactionAmount = tokenAmount / 100; // 1%
        maxHoldingAmount = tokenAmount / 50; // 2%

        // 将部署者和税钱包排除在限制外
        // excludedFromTax[msg.sender] = true;
        // excludedFromTax[_taxWallet] = true;
        excludedFromTax[address(this)] = true;
        
        // excludedFromLimit[msg.sender] = true;
        // excludedFromLimit[_taxWallet] = true;
        excludedFromLimit[address(this)] = true;
         // 添加：在测试环境中缩短冷却时间
        //cooldownTime = 1 seconds; // 改为1秒用于测试
       
    }
    // 重写转账函数，加入代币税和交易限制
    function _transfer(
        address from,
        address to,
        uint256 amount
    ) internal virtual override {
        require(from != address(0), "ERC20: transfer from the zero address");
        require(to != address(0), "ERC20: transfer to the zero address");
        require(amount > 0, "Transfer amount must be greater than 0");

        // 交易限制
        if (!excludedFromLimit[from] || !excludedFromLimit[to]) {
           _checkTransferLimits(from, to, amount);
        }

        // 计算税费
        uint256 taxAmount = 0;
        if (!excludedFromTax[from] && !excludedFromTax[to]) {
            taxAmount = (amount * taxFee) / 100;
        }
        
        // 扣除税费后的实际转账金额
        uint256 transferAmount = amount - taxAmount;
        
        // 分配税费
        if (taxAmount > 0) {
            super._transfer(from, address(this), taxAmount);
            _distributeTax(taxAmount);
        }
        
        // 执行实际转账
        super._transfer(from, to, transferAmount);
        
        // 更新最后交易时间
        lastTransactionTime[from] = block.timestamp;
        lastTransactionTime[to] = block.timestamp;

    }

    // 检查交易限制
    function _checkTransferLimits(address from, address to, uint256 amount) private view {
        // 检查单笔交易限额
        if (!excludedFromLimit[from] && amount > maxTransactionAmount) {
            revert("Exceeds maximum transaction amount");
        }
        
        // 检查持仓限额
        if (to != address(0) && !excludedFromLimit[to]) {
            uint256 futureBalance = balanceOf(to) + amount;
            if (futureBalance > maxHoldingAmount) {
                revert("Exceeds maximum holding amount");
            }
        }
        
        // 检查交易冷却时间
        if (!excludedFromLimit[from] && lastTransactionTime[from] > 0) {
            if (block.timestamp < lastTransactionTime[from] + cooldownTime) {
                revert("Must wait for cooldown period");
            }
        }
    }

    // 分配税费
    function _distributeTax(uint256 taxAmount) private {
        uint256 liquidityAmount = taxAmount / 2; // 50% 用于流动性
        uint256 taxWalletAmount = taxAmount - liquidityAmount; // 50% 分配给税钱包
        
        // 分配给税钱包
        super._transfer(address(this), taxWallet, taxWalletAmount);
        
        // 添加到流动性池
        super._transfer(address(this), liquidityPool, liquidityAmount);
        
        emit TaxDistributed(taxAmount);
    }

    // 设置交易对地址（用于DEX交易）
    function setUniswapPair(address pair) external onlyOwner {
        uniswapPair = pair;
        
    }

    // 更新税率
    function updateTaxFee(uint256 newTaxFee) external onlyOwner {
        require(newTaxFee <= 10, "Tax fee cannot exceed 10%");
        taxFee = newTaxFee;
    }

    // 更新交易限制
    function updateTransactionLimits(uint256 newMaxTransaction, uint256 newMaxHolding) external onlyOwner {
        maxTransactionAmount = newMaxTransaction;
        maxHoldingAmount = newMaxHolding;
    }

     // 排除地址从税费和限制中
    function excludeFromFeeAndLimit(address account, bool excludeTax, bool excludeLimit) external onlyOwner {
        if (excludeTax) {
            excludedFromTax[account] = true;
            } else {
            excludedFromTax[account] = false;
        }
        if (excludeLimit) {
            excludedFromLimit[account] = true;
            } else {
            excludedFromLimit[account] = false;
        }
    }

    function updateLiquidityPool(address newLiquidityPool) external onlyOwner {
    liquidityPool = newLiquidityPool;
    }
    
    // 提取意外发送的代币
    function rescueTokens(address tokenAddress, uint256 amount) external onlyOwner {
        IERC20(tokenAddress).transfer(owner(), amount);
    }

    // 提取意外发送的ETH
    function rescueETH() external onlyOwner {
        payable(owner()).transfer(address(this).balance);
    }
}


