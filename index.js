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
        // Get folder path from command line arguments
        const folderPath = process.argv[2];
        
        if (!folderPath) {
            console.error('Please provide a folder path');
            process.exit(1);
        }

        const absolutePath = path.resolve(folderPath);
        console.log(`Processing images in: ${absolutePath}`);

        // Process images and get metadata
        const imageMetadata = await processImages(absolutePath);

        // Generate CSV file
        await generateCSV(imageMetadata, absolutePath);

        console.log('Process completed successfully!');
    } catch (error) {
        console.error('Error:', error.message);
        process.exit(1);
    }
}

main(); 