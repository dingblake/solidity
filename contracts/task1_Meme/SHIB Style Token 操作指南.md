SHIB Style Token 操作指南

## 1. 项目概述

SHIB Style Token 是一个具有完整经济模型的 Meme 代币，包含代币税机制、流动性池集成和交易限制功能。

### 1.1 核心特性
- **代币税机制**：5-10% 的交易税率
- **流动性池集成**：自动向流动性池分配资金
- **交易限制**：防鲸鱼机制和冷却时间
- **可配置参数**：所有关键参数均可调整

### 1.2 技术栈
- **区块链**：以太坊 Sepolia 测试网
- **智能合约**：Solidity 0.8.24
- **开发框架**：Hardhat
- **前端库**：ethers.js

## 2. 环境准备

### 2.1 系统要求
- Node.js 16+ 
- npm 或 yarn
- Git

### 2.2 安装依赖
```bash
git clone <项目地址>
cd hardhat-project
npm install

 2.3 环境配置
创建 .env 文件：

bash
INFURA_URL=https://sepolia.infura.io/v3/YOUR_PROJECT_ID
PRIVATE_KEY=你的私钥
ETHERSCAN_API_KEY=你的Etherscan API密钥
3. 合约部署
3.1 编译合约
bash
npx hardhat compile
3.2 部署到 Sepolia 测试网
bash
npx hardhat run scripts/memedeploy.js --network sepolia
部署脚本参数：

javascript
const token = await SHIBStyleToken.deploy(
  "SHIB Style Token",  // 代币名称
  "SHIBSTYLE",         // 代币符号
  1000000000,          // 总供应量（10亿）
  deployer.address,    // 税钱包地址
  deployer.address     // 流动性池地址
);
3.3 验证合约
bash
npx hardhat verify --network sepolia <合约地址> "SHIB Style Token" "SHIBSTYLE" 1000000000 "0x税钱包地址" "0x流动性池地址"
4. 合约功能使用
4.1 基本代币操作
查询余额：

javascript
const balance = await token.balanceOf(用户地址);
console.log("余额:", ethers.formatUnits(balance, 18));
转账：

javascript
const tx = await token.transfer(接收地址, 转账数量);
await tx.wait();
授权：

javascript
const tx = await token.approve(被授权地址, 授权数量);
await tx.wait();
4.2 管理功能（仅所有者）
更新税率：

javascript
await token.updateTaxFee(新税率); // 0-10之间
更新交易限制：

javascript
await token.updateTransactionLimits(新最大交易量, 新最大持有量);
排除地址：

javascript
await token.excludeFromFeeAndLimit(地址, 是否排除税费, 是否排除限制);
设置交易对：

javascript
await token.setUniswapPair(Uniswap交易对地址);
5. 测试验证
5.1 运行完整测试
bash
npx hardhat run scripts/testWithFunding.js --network sepolia
5.2 测试内容验证
✅ 代币基本信息查询

✅ 转账功能测试

✅ 税收机制验证

✅ 交易限制测试

✅ 授权和 transferFrom 功能

5.3 边界测试
bash
npx hardhat run scripts/testBoundaries.js --network sepolia
6. 前端集成
6.1 初始化连接
javascript
import { ethers } from 'ethers';

const provider = new ethers.providers.Web3Provider(window.ethereum);
await provider.send("eth_requestAccounts", []);
const signer = provider.getSigner();

const contractAddress = "0x7521955adB74B895e58A9D900c865FAFF865553E";
const abi = [/* 合约 ABI */];
const tokenContract = new ethers.Contract(contractAddress, abi, signer);
6.2 常用功能调用
javascript
// 查询代币信息
const name = await tokenContract.name();
const symbol = await tokenContract.symbol();
const totalSupply = await tokenContract.totalSupply();

// 执行转账
const tx = await tokenContract.transfer(接收地址, 数量);
await tx.wait();

// 查询余额
const balance = await tokenContract.balanceOf(用户地址);
7. 参数配置指南
7.1 经济参数建议
初始税率设置：

测试阶段：5-10%

正式上线：3-7%

成熟阶段：1-3%

交易限制配置：

最大交易量：总供应量 0.5-2%

最大持有量：总供应量 1-5%

冷却时间：5-60分钟

7.2 排除列表管理
必须排除的地址：

合约自身地址

流动性池地址

交易所热钱包

项目方多签钱包

8. 安全注意事项
8.1 私钥管理
永远不要提交私钥到版本控制

使用硬件钱包管理重要私钥

定期更换访问密钥

8.2 合约安全
部署前充分测试所有边界情况

设置合理的 gas 限制

监控合约的异常交易

8.3 经济安全
渐进式调整参数，避免剧烈变化

监控代币分布情况

建立应急响应机制