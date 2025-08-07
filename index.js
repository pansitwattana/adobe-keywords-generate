const path = require('path');
const { processImages } = require('./src/imageProcessor');
const { generateCSV } = require('./src/csvGenerator');
require('dotenv').config();

if (!process.env.GEMINI_API_KEY) {
    console.error('Error: GEMINI_API_KEY is not set in environment variables');
    console.log('Please add GEMINI_API_KEY to your .env file');
    process.exit(1);
}

async function main() {
    try {
        // Parse command line arguments
        const args = process.argv.slice(2);
        
        // Debug: log all arguments
        console.log('Debug - All arguments:', args);
        
        const folderPath = args.find(arg => !arg.startsWith('--'));
        
        if (!folderPath) {
            console.error('Please provide a folder path');
            console.log('Usage: node index.js <folder_path> [--force-ext=jpeg]');
            console.log('Usage with npm: npm run start -- <folder_path> --force-ext=jpeg');
            process.exit(1);
        }

        // Parse force extension argument
        const forceExtArg = args.find(arg => arg.startsWith('--force-ext='));
        let forceExt = forceExtArg ? forceExtArg.split('=')[1] : null;
        
        console.log('Debug - Force ext argument found:', forceExtArg);
        console.log('Debug - Parsed force ext:', forceExt);
        
        if (forceExt && !forceExt.startsWith('.')) {
            // Add dot prefix if not present
            forceExt = '.' + forceExt;
        }

        const absolutePath = path.resolve(folderPath);
        console.log(`Processing images in: ${absolutePath}`);
        if (forceExt) {
            console.log(`Forcing file extension to: ${forceExt}`);
        } else {
            console.log('No force extension specified - using original file extensions');
        }

        // Process images and get metadata
        const imageMetadata = await processImages(absolutePath, forceExt);

        // Generate CSV file
        await generateCSV(imageMetadata, absolutePath);

        console.log('Process completed successfully!');
    } catch (error) {
        console.error('Error:', error.message);
        process.exit(1);
    }
}

main(); 