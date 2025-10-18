 require("@nomiclabs/hardhat-ethers") ;
require("@nomicfoundation/hardhat-toolbox");
require("dotenv").config();
require("hardhat-deploy");



const QUIURL= process.env.INFURA_URL
const accderr =process.env.PRIVATE_KEY
const ETHERSCAN_API_KEY = process.env.ETHERSCAN_API_KEY;

console.log("QUIURL:", process.env.QUIKNODE_URL ? "已设置" : "❌ 未设置");
console.log("accderr:", process.env.PRIVATE_KEY ? "已设置" : "❌ 未设置");
console.log("ETHERSCAN_API_KEY:", process.env.ETHERSCAN_API_KEY ? "已设置" : "❌ 未设置");

// 设置全局代理
const HttpsProxyAgent = require('https-proxy-agent');
const proxyUrl = 'http://192.168.224.1:7897';
const agent = new HttpsProxyAgent(proxyUrl);
/** @type import('hardhat/config').HardhatUserConfig */
module.exports = {
  solidity: "0.8.24",
  networks:{
    sepolia :{
      url:QUIURL,
      accounts: [process.env.PRIVATE_KEY,
                 process.env.PRIVATE_KEY_USER1,  // 用户1
                 process.env.PRIVATE_KEY_USER2,  // 用户2
      ],
      chainId:11155111
    }
  },
  namedAccounts: {
    deployer: {
      default: 0,
    },
  },
   etherscan: {
    apiKey: ETHERSCAN_API_KEY,
    customChains: [
      {
        network: "sepolia",
        chainId: 11155111,
        urls: {
          apiURL: "https://api-sepolia.etherscan.io/api",
          browserURL: "https://sepolia.etherscan.io"
        }
      }
    ]
  },
  sourcify: {
    enabled: false // 启用 Sourcify 验证
  },
  // 为所有 HTTP 请求设置代理
  network: {
    http: {
      agent: agent
    }
  }
};

