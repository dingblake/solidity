// test-unstake.js
const { ethers } = require("hardhat");

async function main() {
    console.log("🧪 专门测试解押功能...");
    
    const [deployer, user1] = await ethers.getSigners();
    
    const metaNodeStakeAddress = "0x6904ad6Ed5c6A96Ff20821777d92769cBD4E849D";
    const MetaNodeStake = await ethers.getContractAt("MetaNodeStake", metaNodeStakeAddress);
    
    // 检查当前状态
    const userInfo = await MetaNodeStake.user(1, user1.address);
    console.log("用户1当前状态:");
    console.log("- 质押余额:", ethers.formatEther(userInfo.stAmount), "STK");
    console.log("- 解押中:", ethers.formatEther(userInfo.unstakeAmount), "STK");
    console.log("- 最后解押时间:", userInfo.lastUnstakeTime.toString());
    
    const poolInfo = await MetaNodeStake.pool(1);
    const currentBlock = await ethers.provider.getBlockNumber();
    console.log("当前区块:", currentBlock);
    console.log("解押锁定区块数:", poolInfo.unstakeLockedBlocks.toString());
    
    // 如果有未完成解押，检查是否可以提取
    if (userInfo.unstakeAmount > 0) {
        const withdrawable = await MetaNodeStake.withdrawableAmount(1, user1.address);
        console.log("可提取金额:", ethers.formatEther(withdrawable), "STK");
        
        if (withdrawable > 0) {
            console.log("执行提取操作...");
            const withdrawTx = await MetaNodeStake.connect(user1).withdraw(1);
            await withdrawTx.wait();
            console.log("✅ 提取成功");
        } else {
            const unlockBlock = Number(userInfo.lastUnstakeTime) + Number(poolInfo.unstakeLockedBlocks);
            console.log(`还需等待 ${unlockBlock - currentBlock} 个区块才能提取`);
        }
    } else {
        // 测试新的解押
        console.log("执行新的解押操作...");
        const unstakeAmount = ethers.parseEther("10");
        const unstakeTx = await MetaNodeStake.connect(user1).unstake(1, unstakeAmount);
        await unstakeTx.wait();
        console.log("✅ 解押申请成功");
    }
}

main().catch(console.error);