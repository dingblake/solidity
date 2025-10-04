 require("@nomiclabs/hardhat-ethers") ;
require("@nomicfoundation/hardhat-toolbox");
require("dotenv").config();
require("hardhat-deploy");



const QUIURL= process.env.INFURA_URL
const accderr =process.env.PRIVATE_KEY

console.log("QUIURL:", process.env.QUIKNODE_URL ? "已设置" : "❌ 未设置");
console.log("accderr:", process.env.PRIVATE_KEY ? "已设置" : "❌ 未设置");

/** @type import('hardhat/config').HardhatUserConfig */
module.exports = {
  solidity: "0.8.24",
  networks:{
    sepolia :{
      url:QUIURL,
      accounts: [process.env.PRIVATE_KEY],
      chainId:11155111
    }
  },
  namedAccounts: {
    deployer: {
      default: 0,
    },
  },
  etherscan: {
    apiKey: process.env.ETHERSCAN_API_KEY,
  }
};
