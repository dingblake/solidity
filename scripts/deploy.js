const fs = require('fs');
const { ethers } = require("hardhat");

async function main() {
  const [deployer] = await ethers.getSigners();

  console.log("Deploying contracts with the account:", deployer.address);

  // 1. 部署NFT合约
  const MyNFT = await ethers.getContractFactory("MyNFT");
  const nft = await MyNFT.deploy("Auction NFT", "ANFT");
  console.log("NFT contract deployed to:", nft.target);

  // 2. 部署可升级拍卖合约
  const AuctionUUPS = await ethers.getContractFactory("AuctionUUPS");
  const auctionImpl = await AuctionUUPS.deploy();
  console.log("Auction implementation deployed to:", auctionImpl.target);

  // 3. 部署工厂合约
  const AuctionFactory = await ethers.getContractFactory("AuctionFactory");
  const factory = await AuctionFactory.deploy(auctionImpl.target);
  console.log("Factory contract deployed to:", factory.target);

  // 保存部署地址
  const deploymentInfo = {
    nft: nft.target,
    auctionImplementation: auctionImpl.target,
    factory: factory.target,
    network: network.name
  };

  fs.writeFileSync('deployment.json', JSON.stringify(deploymentInfo, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});