// scripts/complete_pool0_withdrawal.js
const { ethers } = require("hardhat");

async function main() {
    console.log("🚀 一键完成池子0 ETH提取...");
    
    const [deployer, user1] = await ethers.getSigners();
    
    const metaNodeStakeAddress = "0x6904ad6Ed5c6A96Ff20821777d92769cBD4E849D";
    const MetaNodeStake = await ethers.getContractAt("MetaNodeStake", metaNodeStakeAddress);

    console.log("用户1地址:", user1.address);
    
    // 检查当前状态
    const userInfo = await MetaNodeStake.user(0, user1.address);
    const pool0 = await MetaNodeStake.pool(0);
    const currentBlock = await ethers.provider.getBlockNumber();
    
    console.log("当前状态:");
    console.log("  - 质押量:", ethers.formatEther(userInfo.stAmount), "ETH");
    console.log("  - 解押中:", ethers.formatEther(userInfo.unstakeAmount), "ETH");
    
    // 情况1: 可以直接提取
    const withdrawable = await MetaNodeStake.withdrawableAmount(0, user1.address);
    if (withdrawable > 0) {
        console.log(`\n💰 直接提取 ${ethers.formatEther(withdrawable)} ETH...`);
        
        const balanceBefore = await ethers.provider.getBalance(user1.address);
        const withdrawTx = await MetaNodeStake.connect(user1).withdraw(0);
        const receipt = await withdrawTx.wait();
        
        const balanceAfter = await ethers.provider.getBalance(user1.address);
        const gasCost = receipt.gasUsed * receipt.gasPrice;
        const netReceived = (balanceAfter - balanceBefore) + gasCost;
        
        console.log("✅ 提取成功!");
        console.log("  - 实际收到:", ethers.formatEther(netReceived), "ETH");
        console.log("  - Gas费用:", ethers.formatEther(gasCost), "ETH");
        return;
    }
    
    // 情况2: 需要先解押
    if (userInfo.stAmount > 0 && userInfo.unstakeAmount === 0) {
        console.log(`\n🔄 先解押 ${ethers.formatEther(userInfo.stAmount)} ETH...`);
        
        const unstakeTx = await MetaNodeStake.connect(user1).unstake(0, userInfo.stAmount);
        await unstakeTx.wait();
        console.log("✅ 解押请求成功!");
        
        // 计算解锁时间
        const newUserInfo = await MetaNodeStake.user(0, user1.address);
        const unlockBlock = BigInt(newUserInfo.lastUnstakeTime.toString()) + BigInt(pool0.unstakeLockedBlocks.toString());
        const blocksNeeded = Number(unlockBlock) - currentBlock;
        
        console.log("\n⏳ 需要等待解锁:");
        console.log("  - 解锁区块:", unlockBlock.toString());
        console.log("  - 还需要等待:", blocksNeeded, "个区块");
        console.log("  - 预计时间:", Math.ceil(blocksNeeded * 12 / 60), "分钟");
        console.log("\n等待解锁期过后，再次运行此脚本提取ETH");
        return;
    }
    
    // 情况3: 已经解押但还在锁定期
    if (userInfo.unstakeAmount > 0 && withdrawable === 0) {
        const unlockBlock = BigInt(userInfo.lastUnstakeTime.toString()) + BigInt(pool0.unstakeLockedBlocks.toString());
        const blocksNeeded = Number(unlockBlock) - currentBlock;
        
        console.log("\n⏳ 解押的ETH还在锁定期:");
        console.log("  - 解押中:", ethers.formatEther(userInfo.unstakeAmount), "ETH");
        console.log("  - 解锁区块:", unlockBlock.toString());
        console.log("  - 还需要等待:", Math.max(0, blocksNeeded), "个区块");
        console.log("  - 预计时间:", Math.ceil(blocksNeeded * 12 / 60), "分钟");
        return;
    }
    
    console.log("❌ 没有可提取的ETH");
}

main().catch(console.error);