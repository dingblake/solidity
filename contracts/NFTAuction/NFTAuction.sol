// SPDX-License-Identifier: SEE LICENSE IN LICENSE
pragma solidity ^0.8.0;
/* 任务目标
使用 Hardhat 框架开发一个 NFT 拍卖市场。
使用 Chainlink 的 feedData 预言机功能，计算 ERC20 和以太坊到美元的价格。
使用 UUPS/透明代理模式实现合约升级。
使用类似于 Uniswap V2 的工厂模式管理每场拍卖。
实现 NFT 拍卖市场
NFT 合约：
使用 ERC721 标准实现一个 NFT 合约。
支持 NFT 的铸造和转移。
拍卖合约：
实现一个拍卖合约，支持以下功能：
创建拍卖：允许用户将 NFT 上架拍卖。
出价：允许用户以 ERC20 或以太坊出价。
结束拍卖：拍卖结束后，NFT 转移给出价最高者，资金转移给卖家。
工厂模式：
使用类似于 Uniswap V2 的工厂模式，管理每场拍卖。
工厂合约负责创建和管理拍卖合约实例。
集成 Chainlink 预言机
价格计算：
使用 Chainlink 的 feedData 预言机，获取 ERC20 和以太坊到美元的价格。
在拍卖合约中，将出价金额转换为美元，方便用户比较。
跨链拍卖：
使用 Chainlink 的 CCIP 功能，实现 NFT 跨链拍卖。
允许用户在不同链上参与拍卖。
合约升级
UUPS/透明代理：
使用 UUPS 或透明代理模式实现合约升级。
确保拍卖合约和工厂合约可以安全升级。
测试与部署
测试：
编写单元测试和集成测试，覆盖所有功能。
部署：
使用 Hardhat 部署脚本，将合约部署到测试网（如 Goerli 或 Sepolia）。 */

import "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";
import "@openzeppelin/contracts/token/ERC721/IERC721.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@chainlink/contracts/src/v0.8/shared/interfaces/AggregatorV3Interface.sol";

contract NFTAuction is Initializable, OwnableUpgradeable {
    struct AuctionItem {
        uint256 auctionId;
        address nftAddress;
        uint256 tokenId;
        address seller;
        uint256 startTime;
        uint256 endTime;
        uint256 startPrice;
        address highestBidder;
        uint256 highestBid;
        bool ended;
        address paymentToken; // 支持原生币(0x0)或ERC20地址
    }

    mapping(uint256 => AuctionItem) public auctions;
    mapping(address => mapping(uint256 => uint256)) public userBids;
    
    uint256 public auctionCounter;
    address public factory;
    
    // Chainlink 价格预言机
    AggregatorV3Interface internal ethPriceFeed;
    mapping(address => AggregatorV3Interface) public erc20PriceFeeds;

    event AuctionCreated(
        uint256 indexed auctionId,
        address indexed nftAddress,
        uint256 indexed tokenId,
        address seller
    );
    event BidPlaced(uint256 indexed auctionId, address bidder, uint256 amount);
    event AuctionEnded(uint256 indexed auctionId, address winner, uint256 amount);

    modifier onlyFactory() {
        require(msg.sender == factory, "Only factory can call");
        _;
    }

    function initialize() public virtual initializer {
        __Ownable_init();
        auctionCounter = 0;
        factory = msg.sender;
        
        // 初始化ETH/USD价格预言机 (Sepolia测试网)
        ethPriceFeed = AggregatorV3Interface(0x694AA1769357215DE4FAC081bf1f309aDC325306);
    }

    function createAuction(
        address _nftAddress,
        uint256 _tokenId,
        uint256 _startPrice,
        uint256 _duration,
        address _paymentToken
    ) external onlyFactory returns (uint256) {
        require(_duration > 0, "Duration must be positive");
        
        auctionCounter++;
        uint256 startTime = block.timestamp;
        uint256 endTime = startTime + _duration;

        auctions[auctionCounter] = AuctionItem({
            auctionId: auctionCounter,
            nftAddress: _nftAddress,
            tokenId: _tokenId,
            seller: tx.origin,
            startTime: startTime,
            endTime: endTime,
            startPrice: _startPrice,
            highestBidder: address(0),
            highestBid: 0,
            ended: false,
            paymentToken: _paymentToken
        });

        emit AuctionCreated(auctionCounter, _nftAddress, _tokenId, tx.origin);
        return auctionCounter;
    }

    function placeBid(uint256 _auctionId, uint256 _bidAmount) external payable {
        AuctionItem storage auction = auctions[_auctionId];
        require(block.timestamp >= auction.startTime, "Auction not started");
        require(block.timestamp <= auction.endTime, "Auction ended");
        require(!auction.ended, "Auction already ended");
        require(_bidAmount > auction.highestBid, "Bid too low");

        // 处理支付
        if (auction.paymentToken == address(0)) {
            require(msg.value == _bidAmount, "ETH amount mismatch");
        } else {
            require(msg.value == 0, "ETH not needed for ERC20 bids");
            IERC20(auction.paymentToken).transferFrom(msg.sender, address(this), _bidAmount);
        }

        // 退还前一个最高出价者的资金
        if (auction.highestBidder != address(0)) {
            refundPreviousBidder(_auctionId);
        }

        auction.highestBidder = msg.sender;
        auction.highestBid = _bidAmount;
        userBids[msg.sender][_auctionId] = _bidAmount;

        emit BidPlaced(_auctionId, msg.sender, _bidAmount);
    }

    function refundPreviousBidder(uint256 _auctionId) internal {
        AuctionItem storage auction = auctions[_auctionId];
        uint256 previousBid = userBids[auction.highestBidder][_auctionId];
        
        if (auction.paymentToken == address(0)) {
            payable(auction.highestBidder).transfer(previousBid);
        } else {
            IERC20(auction.paymentToken).transfer(auction.highestBidder, previousBid);
        }
    }

    function endAuction(uint256 _auctionId) external {
        AuctionItem storage auction = auctions[_auctionId];
        require(block.timestamp > auction.endTime, "Auction not ended");
        require(!auction.ended, "Auction already ended");
        require(msg.sender == auction.seller || msg.sender == owner(), "Not authorized");

        auction.ended = true;

        if (auction.highestBidder != address(0)) {
            // 转移NFT给获胜者
            IERC721(auction.nftAddress).transferFrom(address(this), auction.highestBidder, auction.tokenId);
            
            // 支付给卖家
            if (auction.paymentToken == address(0)) {
                payable(auction.seller).transfer(auction.highestBid);
            } else {
                IERC20(auction.paymentToken).transfer(auction.seller, auction.highestBid);
            }
            
            emit AuctionEnded(_auctionId, auction.highestBidder, auction.highestBid);
        } else {
            // 无人出价，退回NFT
            IERC721(auction.nftAddress).transferFrom(address(this), auction.seller, auction.tokenId);
            emit AuctionEnded(_auctionId, address(0), 0);
        }
    }

    // Chainlink 价格查询功能
    function getEthUsdPrice() public view returns (int256) {
        (, int256 price, , , ) = ethPriceFeed.latestRoundData();
        return price; // 返回ETH/USD价格 (8 decimals)
    }

    function getBidValueInUSD(uint256 _auctionId, uint256 _bidAmount) 
        public 
        view 
        returns (uint256) 
    {
        AuctionItem memory auction = auctions[_auctionId];
        int256 tokenPrice;
        
        if (auction.paymentToken == address(0)) {
            tokenPrice = getEthUsdPrice();
        } else {
            require(address(erc20PriceFeeds[auction.paymentToken]) != address(0), "Price feed not set");
            (, tokenPrice, , , ) = erc20PriceFeeds[auction.paymentToken].latestRoundData();
        }
        
        // 计算美元价值 (考虑小数位)
        uint256 usdValue = (_bidAmount * uint256(tokenPrice)) / 1e8;
        return usdValue;
    }

    function setPriceFeed(address _token, address _priceFeed) external onlyOwner {
        erc20PriceFeeds[_token] = AggregatorV3Interface(_priceFeed);
    }
}
