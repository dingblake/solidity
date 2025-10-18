const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("SHIBStyleToken Tests", function () {
  let token;
  let owner;
  let user1;
  let user2;
  let user3; // 添加新的测试用户

  beforeEach(async function () {
    [owner, user1, user2, user3] = await ethers.getSigners(); // 添加 user3

    const SHIBStyleToken = await ethers.getContractFactory("SHIBStyleToken");
    token = await SHIBStyleToken.deploy(
      "SHIB Style Token",
      "SHIBSTYLE",
      1000000, // 使用较小的供应量便于测试
      owner.address,
      owner.address
    );
    await token.waitForDeployment();

    // 只排除 user1 和 user2 的限制，user3 保持受限制状态
    await token.excludeFromFeeAndLimit(user1.address, false, true);
    await token.excludeFromFeeAndLimit(user2.address, false, true);
    // 注意：不要排除 user3，这样我们可以测试限制功能
  });

  it("测试1: 税费功能", async function () {
    await token.transfer(user1.address, 100n);
    expect(await token.balanceOf(user1.address)).to.equal(95n);
  });

  it("测试2: 交易金额限制", async function () {
    const maxTx = await token.maxTransactionAmount();
    
    // 使用 user3 测试限制（user3 没有被排除）
    await expect(
      token.transfer(user3.address, maxTx + 1n)
    ).to.be.revertedWith("Exceeds maximum transaction amount");
  });

  it("测试3: 持仓限制", async function () {
    const maxHolding = await token.maxHoldingAmount();
    const maxTx = await token.maxTransactionAmount();
    
    console.log("最大持仓:", maxHolding.toString());
    console.log("最大交易:", maxTx.toString());
    
    // 使用 user3 测试持仓限制
    // 先转一次使余额接近最大持仓
    await token.transfer(user3.address, maxTx);
    
    const currentBalance = await token.balanceOf(user3.address);
    console.log("当前余额:", currentBalance.toString());
    
    // 再次转账应该触发持仓限制
    await expect(
      token.transfer(user3.address, 1n)
    ).to.be.revertedWith("Exceeds maximum holding amount");
  });

  it("测试4: 排除地址功能", async function () {
    await token.excludeFromFeeAndLimit(user1.address, true, false);
    await token.transfer(user1.address, 100n);
    expect(await token.balanceOf(user1.address)).to.equal(100n);
  });
});