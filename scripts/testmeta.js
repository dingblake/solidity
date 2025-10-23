const { ethers } = require("hardhat");

async function main() {
    console.log("🧪 开始测试合约功能（Sepolia测试网）...");
    
    const [deployer, user1] = await ethers.getSigners();
    
    // 使用新部署的合约地址
    const metaNodeStakeAddress = "0x6904ad6Ed5c6A96Ff20821777d92769cBD4E849D";
    const stakeTokenAddress = "0x4b1098Fa942a75474337b45cA3e74a82C5687Ba7";
    const metaNodeTokenAddress = "0x992aDb00C00B13e3ab6596bEF0c52289E15463EE";
    
    console.log("部署者地址:", deployer.address);
    console.log("用户1地址:", user1.address);
    
    // 获取已部署的合约实例
    const MetaNodeStake = await ethers.getContractAt(
        "MetaNodeStake",
        metaNodeStakeAddress
    );
    
    const StakeToken = await ethers.getContractAt(
        "MockERC20", 
        stakeTokenAddress
    );

    const MetaNodeToken = await ethers.getContractAt(
        "MockERC20",
        metaNodeTokenAddress
    );

    console.log("1. 测试质押池信息...");
    const poolLength = await MetaNodeStake.poolLength();
    console.log("✅ 池子数量:", poolLength.toString());

    // 检查池子详情
    for (let i = 0; i < poolLength; i++) {
        const pool = await MetaNodeStake.pool(i);
        console.log(`池 ${i}:`, {
            stTokenAddress: pool.stTokenAddress,
            poolWeight: ethers.formatEther(pool.poolWeight),
            minDepositAmount: ethers.formatEther(pool.minDepositAmount),
            unstakeLockedBlocks: pool.unstakeLockedBlocks.toString()
        });
    }

    // 测试质押功能
    console.log("\n2. 测试ERC20质押...");
    
    // 先检查用户1的余额
    const user1BalanceBefore = await StakeToken.balanceOf(user1.address);
    console.log("用户1 STK余额:", ethers.formatEther(user1BalanceBefore));
    
    // 如果用户1没有足够的STK，从部署者转移
    if (user1BalanceBefore < ethers.parseEther("100")) {
        console.log("给用户1分配质押代币...");
        const transferTx = await StakeToken.transfer(user1.address, ethers.parseEther("100"));
        await transferTx.wait();
        console.log("✅ 转移100 STK给用户1成功");
    }

    // 检查用户1的ETH余额（用于支付gas费）
    let user1ETHBalance = await ethers.provider.getBalance(user1.address);
    console.log("用户1 ETH余额:", ethers.formatEther(user1ETHBalance));
    
    // 如果用户1没有足够的ETH，从部署者转移一些
    const requiredETH = ethers.parseEther("0.6"); // 质押0.1 ETH + gas费
    if (user1ETHBalance < requiredETH) {
        console.log("给用户1转账ETH用于支付gas费和质押...");
        const transferETHTx = await deployer.sendTransaction({
            to: user1.address,
            value: ethers.parseEther("0.7") // 多转一些确保足够
        });
        await transferETHTx.wait();
        console.log("✅ 转账0.7 ETH给用户1成功");
        
        // 更新余额
        user1ETHBalance = await ethers.provider.getBalance(user1.address);
        console.log("用户1新ETH余额:", ethers.formatEther(user1ETHBalance));
    }

    // 授权 - 先检查当前授权额度
    const currentAllowance = await StakeToken.allowance(user1.address, metaNodeStakeAddress);
    console.log("当前授权额度:", ethers.formatEther(currentAllowance));
    
    if (currentAllowance < ethers.parseEther("50")) {
        console.log("用户1授权50 STK给质押合约...");
        const approveTx = await StakeToken.connect(user1).approve(
            metaNodeStakeAddress, 
            ethers.parseEther("50")
        );
        await approveTx.wait();
        console.log("✅ 授权成功");
        
        // 验证授权
        const newAllowance = await StakeToken.allowance(user1.address, metaNodeStakeAddress);
        console.log("新的授权额度:", ethers.formatEther(newAllowance));
    }

    // 用户1质押
    console.log("用户1开始质押50 STK...");
    try {
        const depositTx = await MetaNodeStake.connect(user1).deposit(1, ethers.parseEther("50"));
        await depositTx.wait();
        console.log("✅ 用户1质押50 STK成功");
    } catch (error) {
        console.error("❌ 质押失败:", error.message);
        throw error;
    }

    // 检查质押余额
    const userInfo = await MetaNodeStake.user(1, user1.address);
    console.log("✅ 用户1质押余额:", ethers.formatEther(userInfo.stAmount), "STK");

    // 检查池子总质押量
    const poolInfo = await MetaNodeStake.pool(1);
    console.log("✅ 池子1总质押量:", ethers.formatEther(poolInfo.stTokenAmount), "STK");

    
    console.log("\n3. 等待奖励积累（需要等待区块产生）...");
    console.log("⚠️  在Sepolia测试网上，奖励会随着新区块的产生而自动积累");
    console.log("⚠️  现在检查初始奖励状态...");

    // 检查待领取奖励（初始状态）
    const pendingReward = await MetaNodeStake.pendingMetaNode(1, user1.address);
    console.log("✅ 用户1初始待领取奖励:", ethers.formatEther(pendingReward), "MNR");

    // 测试领取奖励（可能为0，因为还没有新区块）
    console.log("\n4. 测试领取奖励功能...");
    if (pendingReward > 0) {
        const claimTx = await MetaNodeStake.connect(user1).claim(1);
        await claimTx.wait();
        console.log("✅ 用户1领取奖励成功");
        
        // 检查奖励余额
        const userRewardBalance = await MetaNodeToken.balanceOf(user1.address);
        console.log("✅ 用户1奖励余额:", ethers.formatEther(userRewardBalance), "MNR");
    } else {
        console.log("⚠️  当前没有可领取的奖励（需要等待新区块产生）");
    }

    // 测试解押功能 - 先检查是否有未完成的解押
    console.log("\n5. 测试解押功能...");
    
    // 检查用户当前解押状态
    const currentUserInfo = await MetaNodeStake.user(1, user1.address);
    console.log("用户1当前解押状态:", {
        stAmount: ethers.formatEther(currentUserInfo.stAmount),
        unstakeAmount: ethers.formatEther(currentUserInfo.unstakeAmount),
        lastUnstakeTime: currentUserInfo.lastUnstakeTime.toString()
    });
    
    // 如果有未完成的解押，先完成它
    if (currentUserInfo.unstakeAmount > 0) {
        console.log("检测到未完成的解押请求，先检查是否可以提取...");
        
        const withdrawable = await MetaNodeStake.withdrawableAmount(1, user1.address);
        console.log("可提取金额:", ethers.formatEther(withdrawable), "STK");
        
        if (withdrawable > 0) {
            console.log("可以提取解押的代币，正在提取...");
            const withdrawTx = await MetaNodeStake.connect(user1).withdraw(1);
            await withdrawTx.wait();
            console.log("✅ 提取解押代币成功");
            
            // 重新检查用户信息
            const updatedUserInfo = await MetaNodeStake.user(1, user1.address);
            if (updatedUserInfo.unstakeAmount == 0) {
                console.log("✅ 解押请求已完成，现在可以测试新的解押");
            }
        } else {
            console.log("解押代币还在锁定期，无法提取");
            const currentBlock = await ethers.provider.getBlockNumber();
            const unlockBlock = Number(currentUserInfo.lastUnstakeTime) + Number(poolInfo.unstakeLockedBlocks);
            console.log(`解锁需要等待到区块: ${unlockBlock} (当前区块: ${currentBlock})`);
            console.log(`还需要等待: ${unlockBlock - currentBlock} 个区块`);
            return; // 直接返回，因为无法继续测试解押
        }
    }

    // 只有当没有未完成的解押时，才测试新的解押
    const updatedUserInfo = await MetaNodeStake.user(1, user1.address);
    if (updatedUserInfo.unstakeAmount == 0) {
        console.log("测试新的解押请求...");
        
        // 确保用户有足够的质押余额
        if (updatedUserInfo.stAmount >= ethers.parseEther("20")) {
            const unstakeTx = await MetaNodeStake.connect(user1).unstake(1, ethers.parseEther("20"));
            await unstakeTx.wait();
            console.log("✅ 用户1申请解押20 STK成功");

            // 检查解押状态
            const userInfoAfterUnstake = await MetaNodeStake.user(1, user1.address);
            console.log("✅ 用户1剩余质押:", ethers.formatEther(userInfoAfterUnstake.stAmount), "STK");
            console.log("✅ 用户1解押中:", ethers.formatEther(userInfoAfterUnstake.unstakeAmount), "STK");

            // 检查可提取金额（应该为0，因为锁定期未到）
            const withdrawable = await MetaNodeStake.withdrawableAmount(1, user1.address);
            console.log("✅ 用户1可提取金额:", ethers.formatEther(withdrawable), "STK");
            
            // 显示解锁信息
            const currentBlock = await ethers.provider.getBlockNumber();
            const unlockBlock = Number(userInfoAfterUnstake.lastUnstakeTime) + Number(poolInfo.unstakeLockedBlocks);
            console.log(`解押将在区块 ${unlockBlock} 解锁 (当前区块: ${currentBlock})`);
        } else {
            console.log("❌ 用户1质押余额不足，无法解押20 STK");
            console.log("当前质押余额:", ethers.formatEther(updatedUserInfo.stAmount), "STK");
        }
    } else {
        console.log("❌ 用户1仍有未完成的解押请求，无法测试新的解押");
        console.log("未完成解押金额:", ethers.formatEther(updatedUserInfo.unstakeAmount), "STK");
    }

    // 测试原生币质押 - 使用更小的金额
    console.log("\n6. 测试原生币质押...");
    
    // 再次检查用户1的ETH余额
    user1ETHBalance = await ethers.provider.getBalance(user1.address);
    console.log("用户1当前ETH余额:", ethers.formatEther(user1ETHBalance));
    
    // 计算可以质押的金额（保留一些ETH用于后续交易的gas费）
    const availableForStaking = user1ETHBalance - ethers.parseEther("0.05"); // 保留0.05 ETH作为gas费
    const nativeStakeAmount = availableForStaking > ethers.parseEther("0.1") ? 
        ethers.parseEther("0.1") : // 如果足够，质押0.1 ETH
        availableForStaking; // 否则质押可用金额
    
    if (nativeStakeAmount >= ethers.parseEther("0.1")) { // 至少满足最小质押金额
        console.log(`用户1开始质押${ethers.formatEther(nativeStakeAmount)} ETH...`);
        const nativeDepositTx = await MetaNodeStake.connect(user1).depositnativeCurrency({
            value: nativeStakeAmount
        });
        await nativeDepositTx.wait();
        console.log(`✅ 用户1质押${ethers.formatEther(nativeStakeAmount)} ETH成功`);

        // 检查原生币质押
        const nativeUserInfo = await MetaNodeStake.user(0, user1.address);
        console.log("✅ 用户1原生币质押:", ethers.formatEther(nativeUserInfo.stAmount), "ETH");
    } else {
        console.log("❌ 用户1ETH余额不足，无法进行原生币质押测试");
        console.log("   最小质押金额: 0.1 ETH");
        console.log("   可用金额:", ethers.formatEther(availableForStaking), "ETH");
    }

    // 显示合约状态摘要
    console.log("\n📊 当前合约状态摘要:");
    console.log("   - 池子1总质押量:", ethers.formatEther(poolInfo.stTokenAmount), "STK");
    const pool0 = await MetaNodeStake.pool(0);
    console.log("   - 池子0总质押量:", ethers.formatEther(pool0.stTokenAmount), "ETH");
    
    const finalUserInfo = await MetaNodeStake.user(1, user1.address);
    console.log("   - 用户1总质押:", ethers.formatEther(finalUserInfo.stAmount), "STK");
    
    const nativeUserInfo = await MetaNodeStake.user(0, user1.address);
    if (nativeUserInfo.stAmount > 0) {
        console.log("   - 用户1原生币质押:", ethers.formatEther(nativeUserInfo.stAmount), "ETH");
    }
    
    console.log("   - 用户1解押中:", ethers.formatEther(finalUserInfo.unstakeAmount), "STK");
    console.log("   - 合约奖励代币余额:", ethers.formatEther(await MetaNodeToken.balanceOf(metaNodeStakeAddress)), "MNR");

    console.log("\n🎉 合约功能测试完成!");

}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error("测试失败:", error);
        process.exit(1);
    });