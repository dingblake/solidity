const hre = require("hardhat");

async function main() {
  console.log("开始部署到 Sepolia 测试网...");
  const [deployer] = await hre.ethers.getSigners();
  
   console.log("部署者地址:", deployer.address);
   
   const balance = await hre.ethers.provider.getBalance(deployer.address);;
   console.log("部署者余额:", hre.ethers.formatEther(balance), "ETH");
    if (balance === 0n) {
    throw new Error("账户余额不足，请先获取 Sepolia ETH");
  }
  // 先部署代币合约

  let token;
  let tokenAddress;
  try {
  const SHIBStyleToken = await hre.ethers.getContractFactory("SHIBStyleToken");
  console.log("正在部署代币合约...");

  const token = await SHIBStyleToken.deploy(
    "SHIB Style Token",  // 代币名称
    "SHIBSTYLE",         // 代币符号
    1000000000,          // 10亿代币
    deployer.address,    // 税钱包
    deployer.address     // 流动性池地址（先用部署者地址）
  );
  
    // 等待部署完成
    console.log("等待交易确认...");
    await token.waitForDeployment();
    
    // 获取合约地址 - 确保使用 await
    const tokenAddress = await token.getAddress();
    console.log("代币合约部署成功!");
    console.log("合约地址:", tokenAddress);

       // 等待一段时间确保区块确认
    console.log("等待区块确认...");
    await new Promise(resolve => setTimeout(resolve, 10000)); // 等待10秒

  // 验证合约信息
    console.log("验证合约信息...");
    const name = await token.name();
    const symbol = await token.symbol();
    const totalSupply = await token.totalSupply();
    const taxFee = await token.taxFee();
  
    console.log("=== 合约信息 ===");
    console.log("代币名称:", name);
    console.log("代币符号:", symbol);
    console.log("总供应量:", totalSupply.toString());
    console.log("交易税率:", taxFee.toString() + "%");
    console.log("================");

    console.log("在Etherscan查看合约: https://sepolia.etherscan.io/address/" + tokenAddress);
    

    // 然后部署流动性管理器
    const LiquidityManager = await hre.ethers.getContractFactory("LiquidityManager");
    const liquidityManager = await LiquidityManager.deploy(
       tokenAddress,
        "0x7a250d5630B4cF539739dF2C5dAcb4c659F2488D" // Uniswap V2 Router 地址
    );
    
    
    await liquidityManager.waitForDeployment();
    const liquidityManagerAddress = await liquidityManager.getAddress();
    console.log("流动性管理器地址:", liquidityManagerAddress);
    
    // 更新代币合约中的流动性池地址
    await token.updateLiquidityPool(liquidityManagerAddress);
    console.log("已更新流动性池地址");

    }   catch (error) {
        console.error("部署过程中出现错误:", error);
    }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

