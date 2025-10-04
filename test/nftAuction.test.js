const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("NFT Auction Market", function () {
  let nft, auctionFactory, auctionImpl;
  let owner, seller, bidder1, bidder2;

  beforeEach(async function () {
    [owner, seller, bidder1, bidder2] = await ethers.getSigners();

    // 部署NFT合约
    const MyNFT = await ethers.getContractFactory("MyNFT");
    nft = await MyNFT.deploy("Test NFT", "TNFT");
    await nft.waitForDeployment();
    
    // 部署拍卖实现合约
    const AuctionUUPS = await ethers.getContractFactory("AuctionUUPS");
    auctionImpl = await AuctionUUPS.deploy();
    await auctionImpl.waitForDeployment();
    
    // 部署工厂合约
    const AuctionFactory = await ethers.getContractFactory("AuctionFactory");
    auctionFactory = await AuctionFactory.deploy(await auctionImpl.getAddress());
    await auctionFactory.waitForDeployment();
  });

  describe("NFT Contract", function () {
    it("Should mint NFT successfully", async function () {
      await nft.mint(owner.address);
      expect(await nft.ownerOf(1)).to.equal(owner.address);
    });
  });

  describe("Auction Creation", function () {
    it("Should create auction through factory", async function () {
      // 先铸造NFT
      await nft.mint(seller.address);
      const nftAddress = await nft.getAddress();
      const factoryAddress = await auctionFactory.getAddress();
      
      console.log("NFT Address:", nftAddress);
      console.log("Factory Address:", factoryAddress);
      console.log("Seller Address:", seller.address);
      
      // 授权NFT给工厂合约
      await nft.connect(seller).approve(factoryAddress, 1);
      console.log("NFT approved to factory");
      
      try {
        // 创建拍卖 - 添加详细的错误处理
        const tx = await auctionFactory.connect(seller).createAuction(
          nftAddress,
          1,
          ethers.parseEther("1.0"),
          86400,
          ethers.ZeroAddress
        );
        
        console.log("Transaction sent, waiting for confirmation...");
        const receipt = await tx.wait();
        console.log("Transaction confirmed in block:", receipt.blockNumber);
        
        const auctionAddress = await auctionFactory.auctions(1);
        console.log("Auction created at:", auctionAddress);
        
        expect(auctionAddress).to.not.equal(ethers.ZeroAddress);
        
        // 验证拍卖合约确实存在
        const auctionCode = await ethers.provider.getCode(auctionAddress);
        expect(auctionCode).to.not.equal("0x");
        
      } catch (error) {
        console.error("❌ Error creating auction:");
        console.error("Error message:", error.message);
        console.error("Error code:", error.code);
        console.error("Error data:", error.data);
        
        // 尝试获取更详细的revert原因
        if (error.reason) {
          console.error("Revert reason:", error.reason);
        }
        
        throw error;
      }
    });
  });

  describe("Bidding", function () {
    let auctionAddress;
    
    beforeEach(async function () {
      // 设置拍卖
      await nft.mint(seller.address);
      const nftAddress = await nft.getAddress();
      const factoryAddress = await auctionFactory.getAddress();
      
      await nft.connect(seller).approve(factoryAddress, 1);
      
      try {
        const tx = await auctionFactory.connect(seller).createAuction(
          nftAddress,
          1,
          ethers.parseEther("1.0"),
          86400,
          ethers.ZeroAddress
        );
        await tx.wait();
        
        auctionAddress = await auctionFactory.auctions(1);
        console.log("Auction created for bidding test:", auctionAddress);
      } catch (error) {
        console.error("❌ Error in beforeEach:", error.message);
        throw error;
      }
    });

    it("Should place bid successfully", async function () {
      const auction = await ethers.getContractAt("AuctionUUPS", auctionAddress);
      
      await expect(
        auction.connect(bidder1).placeBid(1, ethers.parseEther("1.5"), {
          value: ethers.parseEther("1.5")
        })
      ).to.emit(auction, "BidPlaced");
    });
  });
});