const { ethers } = require("hardhat");

async function main() {
    console.log("🚀 开始模块化部署到Sepolia测试网...");
    
    const [deployer] = await ethers.getSigners();
    console.log("📝 部署者地址:", deployer.address);
    
    const balance = await hre.ethers.provider.getBalance(deployer.address);
    console.log("部署者余额:", hre.ethers.formatEther(balance), "ETH");

    // 1. 部署奖励代币
    console.log("\n1. 部署MetaNode奖励代币...");
    const MockERC20 = await ethers.getContractFactory("MockERC20");
    const metaNodeToken = await MockERC20.deploy(
        "MetaNode Reward Token",
        "MNR",
        ethers.parseEther("1000000"),
        18
    );
    
    await metaNodeToken.waitForDeployment();
    const metaNodeTokenAddress = await metaNodeToken.getAddress();
    console.log("✅ MetaNode代币地址:", metaNodeTokenAddress);

    // 等待确认
    await new Promise(resolve => setTimeout(resolve, 10000));

    // 2. 部署质押代币
    console.log("\n2. 部署质押代币...");
    const stakeToken = await MockERC20.deploy(
        "Staking Token", 
        "STK",
        ethers.parseEther("1000000"),
        18
    );
    
    await stakeToken.waitForDeployment();
    const stakeTokenAddress = await stakeToken.getAddress();
    console.log("✅ 质押代币地址:", stakeTokenAddress);

    // 等待确认
    await new Promise(resolve => setTimeout(resolve, 10000));

    // 3. 部署质押合约
    console.log("\n3. 部署质押合约...");
    const MetaNodeStake = await ethers.getContractFactory("MetaNodeStake");
    const currentBlock = await ethers.provider.getBlockNumber();
    
    const metaNodeStake = await MetaNodeStake.deploy(
        metaNodeTokenAddress,
        currentBlock + 10,
        currentBlock + 1000000,
        ethers.parseEther("10")
    );
    
    await metaNodeStake.waitForDeployment();
    const metaNodeStakeAddress = await metaNodeStake.getAddress();
    console.log("✅ 质押合约地址:", metaNodeStakeAddress);

    // 等待确认
    await new Promise(resolve => setTimeout(resolve, 15000));

    // 4. 设置质押池
    console.log("\n4. 配置质押池...");
    
    // 添加原生币质押池
    const nativeTx = await metaNodeStake.addPool(
        "0x0000000000000000000000000000000000000000",
        ethers.parseEther("1"),
        ethers.parseEther("0.1"),
        100
    );
    await nativeTx.wait();
    console.log("✅ 原生币质押池添加成功");

    // 等待确认
    await new Promise(resolve => setTimeout(resolve, 10000));

    // 添加ERC20质押池
    const erc20Tx = await metaNodeStake.addPool(
        stakeTokenAddress,
        ethers.parseEther("1"),
        ethers.parseEther("10"),
        200
    );
    await erc20Tx.wait();
    console.log("✅ ERC20质押池添加成功");

    // 5. 转移奖励代币
    console.log("\n5. 配置奖励资金...");
    const rewardAmount = ethers.parseEther("500000");
    const transferTx = await metaNodeToken.transfer(metaNodeStakeAddress, rewardAmount);
    await transferTx.wait();
    console.log("✅ 已转移奖励代币:", ethers.formatEther(rewardAmount), "MNR");

    console.log("\n🎉 合约部署完成!");
    console.log("==========================================");
    console.log("📊 部署摘要:");
    console.log("------------------------------------------");
    console.log("奖励代币 (MNR):", metaNodeTokenAddress);
    console.log("质押代币 (STK):", stakeTokenAddress);
    console.log("质押合约:", metaNodeStakeAddress);
    
    // 验证部署
    const poolLength = await metaNodeStake.poolLength();
    const startBlock = await metaNodeStake.startBlock();
    const metaNodePerBlock = await metaNodeStake.MetaNodePerBlock();
    
    console.log("池子数量:", poolLength.toString());
    console.log("开始区块:", startBlock.toString());
    console.log("每区块奖励:", ethers.formatEther(metaNodePerBlock), "MNR");
    console.log("==========================================");

    // 验证合约指令
    console.log("\n验证合约到Etherscan:");
    console.log(`npx hardhat verify --network sepolia ${metaNodeTokenAddress} "MetaNode Reward Token" "MNR" "1000000000000000000000000" "18"`);
    console.log(`npx hardhat verify --network sepolia ${stakeTokenAddress} "Staking Token" "STK" "1000000000000000000000000" "18"`);
    console.log(`npx hardhat verify --network sepolia ${metaNodeStakeAddress} "${metaNodeTokenAddress}" "${currentBlock + 10}" "${currentBlock + 1000000}" "${ethers.parseEther("10")}"`);
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error("❌ 部署失败:", error);
        process.exit(1);
    });