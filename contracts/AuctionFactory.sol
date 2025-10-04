// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/access/Ownable.sol";
import "./AuctionUUPS.sol";
import "@openzeppelin/contracts/proxy/ERC1967/ERC1967Proxy.sol";

contract AuctionFactory is Ownable {
    mapping(uint256 => address) public auctions;
    mapping(address => uint256[]) public userAuctions;
    uint256 public auctionCount;
    
    address public implementationContract;
    
    event AuctionLaunched(uint256 indexed auctionId, address auctionAddress);

    constructor(address _implementation) Ownable(msg.sender) {
        implementationContract = _implementation;
        auctionCount = 0;
    }

    function createAuction(
        address _nftAddress,
        uint256 _tokenId,
        uint256 _startPrice,
        uint256 _duration,
        address _paymentToken
    ) external returns (address) {
        // 创建代理合约
        ERC1967Proxy proxy = new ERC1967Proxy(
            implementationContract,
            abi.encodeWithSignature("initialize()")
        );
        
        auctionCount++;
        auctions[auctionCount] = address(proxy);
        userAuctions[msg.sender].push(auctionCount);
        
        // 初始化拍卖
        AuctionUUPS auction = AuctionUUPS(address(proxy));
        auction.createAuction(_nftAddress, _tokenId, _startPrice, _duration, _paymentToken);
        
        // 转移NFT到拍卖合约
        IERC721(_nftAddress).transferFrom(msg.sender, address(proxy), _tokenId);
        
        emit AuctionLaunched(auctionCount, address(proxy));
        return address(proxy);
    }

    function getUserAuctions(address user) 
        external 
        view 
        returns (uint256[] memory) 
    {
        return userAuctions[user];
    }

    function updateImplementation(address _newImplementation) external onlyOwner {
        implementationContract = _newImplementation;
    }
}