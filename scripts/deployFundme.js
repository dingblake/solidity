//import ethers.js 
//create main function
//execute main function


const { ethers } =require("hardhat")
//异步函数 要加async
async function main(){
    // create factory
    const fundMeFactory=await ethers.getContractFactory("FundMe")
    //deploy contract from factory
    console.log("Deploying FundMe contract...")
    const fundMe=await fundMeFactory.deploy(10)
    await fundMe.waitForDeployment()
    console.log("contract has been deployed successfully, contract address is:" + fundMe.target)
}

main().then().catch((error)=>{
    console.error(error)
    process.exit(1)
})
