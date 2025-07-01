const createCsvWriter = require('csv-writer').createObjectCsvWriter;
const path = require('path');

async function generateCSV(imageMetadata, folderPath) {
    const csvWriter = createCsvWriter({
        path: path.join(folderPath, 'adobe_stock_metadata.csv'),
        header: [
            { id: 'filename', title: 'Filename' },
            { id: 'title', title: 'Title' },
            { id: 'keywords', title: 'Keywords' }
        ]
    });

    const records = imageMetadata.map(item => ({
        filename: item.filename,
        title: item.title,
        keywords: item.keywords.join(', ')
    }));

    await csvWriter.writeRecords(records);
    console.log('CSV file has been generated successfully');
}

module.exports = { generateCSV }; 