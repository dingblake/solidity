// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title StakeMath
 * @dev 质押相关的数学计算库，包含奖励计算的核心算法
 * @notice 提供精确的数学计算函数，避免重复代码和计算错误
 */
library StakeMath {
    
    /**
     * @dev 计算用户应得的奖励数量
     * @param stAmount 用户的质押数量
     * @param accMetaNodePerST 累计每单位质押代币的奖励（精度1e18）
     * @param finishedMetaNode 用户已结算的奖励
     * @return 新产生的奖励数量
     * 
     * @notice 计算公式：新奖励 = (质押数量 * 累计奖励率) - 已结算奖励
     * @notice 使用1e18精度来避免浮点数运算，确保计算精度
     * 
     * 示例：
     * - 用户质押100个代币
     * - 累计奖励率为 1.5e18 (表示每质押1个代币获得1.5个奖励)
     * - 已结算奖励为 100e18
     * - 新奖励 = (100 * 1.5e18) / 1e18 - 100 = 50
     */
    function calculateReward(
        uint256 stAmount, 
        uint256 accMetaNodePerST, 
        uint256 finishedMetaNode
    ) internal pure returns (uint256) {
        return (stAmount * accMetaNodePerST) / (1 ether) - finishedMetaNode;
    }
    
    /**
     * @dev 计算质押池应分配的总奖励
     * @param multiplier 奖励乘数（区块数 * 每区块奖励）
     * @param poolWeight 质押池的权重
     * @param totalPoolWeight 所有质押池的总权重
     * @return 该质押池应得的奖励数量
     * 
     * @notice 计算公式：池奖励 = 总奖励 * 池权重 / 总权重
     * @notice 按权重比例分配总奖励给各个质押池
     * 
     * 示例：
     * - 总奖励：1000个代币
     * - 池A权重：30
     * - 总权重：100
     * - 池A奖励 = 1000 * 30 / 100 = 300
     */
    function calculatePoolReward(
        uint256 multiplier,
        uint256 poolWeight,
        uint256 totalPoolWeight
    ) internal pure returns (uint256) {
        return (multiplier * poolWeight) / totalPoolWeight;
    }
    
    /**
     * @dev 计算更新后的累计奖励率
     * @param accMetaNodePerST 当前的累计奖励率
     * @param totalMetaNode 新增的总奖励数量
     * @param stSupply 质押池中的总质押量
     * @return 更新后的累计奖励率
     * 
     * @notice 计算公式：新累计奖励率 = 原累计奖励率 + (新增奖励 * 1e18) / 总质押量
     * @notice 如果总质押量为0，则直接返回原累计奖励率（避免除零错误）
     * @notice 使用1e18精度来保持高精度计算
     * 
     * 示例：
     * - 原累计奖励率：1.0e18
     * - 新增奖励：100个代币
     * - 总质押量：1000个代币
     * - 新增奖励率 = (100 * 1e18) / 1000 = 0.1e18
     * - 新累计奖励率 = 1.0e18 + 0.1e18 = 1.1e18
     */
    function calculateAccumulatedReward(
        uint256 accMetaNodePerST,
        uint256 totalMetaNode,
        uint256 stSupply
    ) internal pure returns (uint256) {
        if (stSupply == 0) return accMetaNodePerST;
        return accMetaNodePerST + (totalMetaNode * (1 ether)) / stSupply;
    }
}