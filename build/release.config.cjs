const base=require('../package.json').build;
module.exports={...base,extraMetadata:{hubChannel:'stable',hubBuildId:new Date().toISOString()},directories:{...base.directories,output:'.deployment/release-087-publish'}};
