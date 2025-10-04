const { ethers } = require("hardhat");

async function main() {
  const [owner, seller, bidder1] = await ethers.getSigners();
  
  console.log("Testing with accounts:");
  console.log("Owner:", owner.address);
  console.log("Seller:", seller.address);
  console.log("Bidder1:", bidder1.address);

  // 从部署文件加载合约地址
  const deployment = require('../deployment.json');
  
  // 连接到已部署的合约
  const nft = await ethers.getContractAt("MyNFT", deployment.nft);
  const factory = await ethers.getContractAt("AuctionFactory", deployment.factory);
  
  console.log("\n1. Minting NFT...");
  await nft.mint(seller.address);
  console.log("NFT minted to seller");
  
  console.log("\n2. Creating auction...");
  await nft.connect(seller).approve(deployment.factory, 1);
  await factory.connect(seller).createAuction(
    deployment.nft,
    1,
    ethers.parseEther("0.1"),
    3600, // 1小时
    ethers.ZeroAddress
  );
  
  const auctionAddress = await factory.auctions(1);
  console.log("Auction created at:", auctionAddress);
  
  console.log("\n3. Placing bid...");
  const auction = await ethers.getContractAt("AuctionUUPS", auctionAddress);
  await auction.connect(bidder1).placeBid(1, ethers.parseEther("0.15"), {
    value: ethers.parseEther("0.15")
  });
  console.log("Bid placed successfully");
  
  console.log("\n4. Checking auction state...");
  const auctionInfo = await auction.auctions(1);
  console.log("Highest bidder:", auctionInfo.highestBidder);
  console.log("Highest bid:", ethers.formatEther(auctionInfo.highestBid), "ETH");
  
  console.log("\n✅ All tests completed successfully!");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});