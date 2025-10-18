const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("Diagnose Tests", function () {
  let token;
  let owner;
  let user1;

  beforeEach(async function () {
    [owner, user1] = await ethers.getSigners();

    const SHIBStyleToken = await ethers.getContractFactory("SHIBStyleToken");
    token = await SHIBStyleToken.deploy(
      "Test Token",
      "TEST",
      1000000,
      owner.address,
      owner.address
    );
    await token.waitForDeployment();
  });

  it("诊断税费问题", async function () {
    console.log("\n=== 税费诊断 ===");
    
    // 检查初始状态
    console.log("初始所有者余额:", (await token.balanceOf(owner.address)).toString());
    console.log("初始用户1余额:", (await token.balanceOf(user1.address)).toString());
    console.log("税率:", (await token.taxFee()).toString() + "%");
    
    // 检查排除状态
    console.log("所有者排除税费:", await token.excludedFromTax(owner.address));
    console.log("用户1排除税费:", await token.excludedFromTax(user1.address));
    console.log("所有者排除限制:", await token.excludedFromLimit(owner.address));
    console.log("用户1排除限制:", await token.excludedFromLimit(user1.address));
    
    // 测试转账
    const amount = 100;
    console.log(`\n测试转账 ${amount} 个代币`);
    
    const tx = await token.transfer(user1.address, amount);
    await tx.wait();
    
    console.log("转账后用户1余额:", (await token.balanceOf(user1.address)).toString());
    console.log("转账后所有者余额:", (await token.balanceOf(owner.address)).toString());
    
    const received = (await token.balanceOf(user1.address)).toString();
    console.log("用户1实际收到:", received);
    
    // 预期：100 - 5% = 95
    if (received === "100") {
      console.log("❌ 问题：没有收取税费");
    } else if (received === "95") {
      console.log("✅ 税费工作正常");
    } else {
      console.log("⚠️  异常：收到", received, "个代币");
    }
  });

  it("诊断交易限制问题", async function () {
    console.log("\n=== 交易限制诊断 ===");
    
    const maxTx = await token.maxTransactionAmount();
    const maxHolding = await token.maxHoldingAmount();
    
    console.log("最大交易金额:", maxTx.toString());
    console.log("最大持仓金额:", maxHolding.toString());
    
    // 确保用户1受限制
    await token.excludeFromFeeAndLimit(user1.address, true, false);
    console.log("用户1排除限制:", await token.excludedFromLimit(user1.address));
    
    try {
      // 尝试超过最大交易金额
      const tx = await token.transfer(user1.address, maxTx + 1n);
      await tx.wait();
      console.log("❌ 问题：超过最大交易金额的限制没有生效");
    } catch (error) {
      if (error.message.includes("Exceeds maximum transaction amount")) {
        console.log("✅ 最大交易金额限制工作正常");
      } else {
        console.log("⚠️  其他错误:", error.message);
      }
    }
    
    try {
      // 尝试超过最大持仓金额
      const tx = await token.transfer(user1.address, maxHolding + 1n);
      await tx.wait();
      console.log("❌ 问题：超过最大持仓金额的限制没有生效");
    } catch (error) {
      if (error.message.includes("Exceeds maximum holding amount")) {
        console.log("✅ 最大持仓金额限制工作正常");
      } else {
        console.log("⚠️  其他错误:", error.message);
      }
    }
  });
});