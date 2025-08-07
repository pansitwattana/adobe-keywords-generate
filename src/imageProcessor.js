// Import necessary modules
const fs = require('fs').promises; // Use promises API for async operations
const path = require('path'); // Utilities for working with file and directory paths
const axios = require('axios'); // HTTP client for Gemini API
require('dotenv').config(); // Load environment variables from .env file

// --- Configuration ---

// Basic Logger Setup
const logger = {
  info: (message, ...args) => console.log(`[INFO] ${message}`, ...args),
  warn: (message, ...args) => console.warn(`[WARN] ${message}`, ...args),
  error: (message, ...args) => console.error(`[ERROR] ${message}`, ...args),
  debug: (message, ...args) => console.debug(`[DEBUG] ${message}`, ...args)
};

// Gemini API Configuration
const geminiApiKey = process.env.GEMINI_API_KEY;
const geminiModel = process.env.GEMINI_MODEL || 'gemini-2.5-flash';

if (!geminiApiKey) {
  logger.error('Gemini API key not found in .env file. Please add GEMINI_API_KEY.');
  process.exit(1);
}

// Processing Configuration
const BATCH_SIZE = parseInt(process.env.BATCH_SIZE || "10", 10);
const BATCH_DELAY_MS = parseInt(process.env.BATCH_DELAY_MS || "1000", 10);

// --- Prompt Definitions ---
const SYSTEM_PROMPT = process.env.SYSTEM_PROMPT;
const USER_PROMPT_TEMPLATE = process.env.USER_PROMPT_TEMPLATE;

if (!SYSTEM_PROMPT) {
  logger.error('SYSTEM_PROMPT not found in .env file. Please add SYSTEM_PROMPT.');
  process.exit(1);
}

if (!USER_PROMPT_TEMPLATE) {
  logger.error('USER_PROMPT_TEMPLATE not found in .env file. Please add USER_PROMPT_TEMPLATE.');
  process.exit(1);
}

// --- Helper Functions ---

/**
 * Validates that the environment prompts are set up to encourage JSON responses.
 * Provides warnings if prompts might lead to parsing issues.
 */
function validatePromptConfiguration() {
  const warnings = [];
  
  if (!SYSTEM_PROMPT.toLowerCase().includes('json')) {
    warnings.push('SYSTEM_PROMPT should explicitly mention JSON format');
  }
  
  if (!USER_PROMPT_TEMPLATE.toLowerCase().includes('json')) {
    warnings.push('USER_PROMPT_TEMPLATE should explicitly request JSON format');
  }
  
  if (warnings.length > 0) {
    logger.warn('Prompt configuration warnings:');
    warnings.forEach(warning => logger.warn(`- ${warning}`));
    logger.warn('Consider updating your .env file with the improved prompts from .env.template');
  }
}



/**
 * Appends processed image metadata to a CSV file.
 * @param {Array<Object>} data - Array of metadata objects to append.
 * @param {string} outputPath - Path to the CSV file.
 */
async function appendToCSV(data, outputPath) {
  const csvRows = data.map(item => {
    const keywords = Array.isArray(item.keywords) ? item.keywords.join(';') : '';
    const escapedTitle = item.title ? item.title.replace(/"/g, '""') : '';
    const escapedKeywords = keywords.replace(/"/g, '""');
    return `"${item.filename}","${escapedTitle}","${escapedKeywords}","${item.qualityScore}"\n`;
  });
  try {
    await fs.appendFile(outputPath, csvRows.join(''));
    logger.debug(`Appended ${data.length} rows to ${outputPath}`);
  } catch (error) {
    logger.error(`Failed to append data to CSV file ${outputPath}:`, error);
    throw error;
  }
}

/**
 * Normalizes image filename extension to a default (e.g., .jpeg).
 * @param {string} filename - The original filename.
 * @param {string} [defaultExt='.jpeg'] - The default extension to use.
 * @returns {string} - The filename with the normalized extension.
 */
function normalizeImageExtension(filename, defaultExt = '.jpeg') {
  const baseName = path.basename(filename, path.extname(filename));
  return baseName + defaultExt;
}

/**
 * Validates if the provided path is an existing, readable directory.
 * @param {string} folderPath - The path to validate.
 * @throws {Error} If the path is invalid or not accessible.
 */
async function validateFolderPath(folderPath) {
  try {
    const stats = await fs.stat(folderPath);
    if (!stats.isDirectory()) {
      throw new Error(`Path is not a directory: ${folderPath}`);
    }
    logger.debug(`Folder path validated successfully: ${folderPath}`);
  } catch (error) {
    if (error.code === 'ENOENT') {
      logger.error(`Folder path does not exist: ${folderPath}`);
      throw new Error(`Folder path does not exist: ${folderPath}`);
    } else if (error.code === 'EACCES') {
      logger.error(`Permission denied for folder path: ${folderPath}`);
      throw new Error(`Permission denied for folder path: ${folderPath}`);
    } else {
      logger.error(`Invalid folder path: ${folderPath}`, error.message);
      throw error;
    }
  }
}

/**
 * Generates metadata for an image file using Gemini API.
 * @param {string} filename - The image filename.
 * @param {string} imagePath - The full path to the image file.
 * @param {string} apiKey - The Gemini API key.
 * @returns {Promise<Object>} The generated metadata object.
 */
async function generateImageMetadata(filename, imagePath, apiKey) {
  const normalizedFilename = normalizeImageExtension(filename);
  const baseFilename = path.basename(imagePath);
  
  try {
    // Read image file buffer
    const imageBuffer = await fs.readFile(imagePath);
    const imageBase64 = imageBuffer.toString('base64');
    
    // Determine mime type based on file extension
    const ext = path.extname(filename).toLowerCase();
    let mimeType = 'image/jpeg';
    if (ext === '.png') {
      mimeType = 'image/png';
    } else if (ext === '.jpg' || ext === '.jpeg') {
      mimeType = 'image/jpeg';
    }
    
    // Build Gemini API endpoint
    const geminiEndpoint = `https://generativelanguage.googleapis.com/v1beta/models/${geminiModel}:generateContent?key=${apiKey}`;

    // Build the parts array
    const geminiParts = [
      { text: SYSTEM_PROMPT },
      { text: USER_PROMPT_TEMPLATE }
    ];

    // Add image as inline_data
    geminiParts.push({
      inline_data: {
        mime_type: mimeType,
        data: imageBase64
      }
    });

    const geminiRequest = {
      contents: [
        { parts: geminiParts }
      ],
      generationConfig: {
        // temperature: 0.1,
        // topK: 1,
        // topP: 0.8,
        responseMimeType: "application/json"
      }
    };

    let response;
    try {
      response = await axios.post(geminiEndpoint, geminiRequest, {
        headers: { 'Content-Type': 'application/json' }
      });
    } catch (error) {
      logger.error(`Gemini API error for ${baseFilename}:`, error.response?.data || error.message);
      return { 
        filename: normalizedFilename, 
        title: "API Error", 
        keywords: ["api_error"], 
        qualityScore: 0 
      };
    }

    // Parse Gemini response
    try {
      const geminiResult = response.data;
      
      // Detailed validation of response structure
      if (!geminiResult) {
        throw new Error('Empty response from Gemini API');
      }
      
      if (!geminiResult.candidates || !Array.isArray(geminiResult.candidates) || geminiResult.candidates.length === 0) {
        logger.debug('Full Gemini response:', JSON.stringify(geminiResult, null, 2));
        throw new Error('No candidates in Gemini API response');
      }
      
      const candidate = geminiResult.candidates[0];
      
      // Check for safety filtering or content blocks
      if (candidate.finishReason && candidate.finishReason !== 'STOP') {
        logger.warn(`Gemini response was filtered for ${baseFilename}. Reason: ${candidate.finishReason}`);
        if (candidate.finishReason === 'SAFETY') {
          throw new Error('Content was blocked by Gemini safety filters');
        } else if (candidate.finishReason === 'RECITATION') {
          throw new Error('Content was blocked due to recitation concerns');
        } else {
          throw new Error(`Content generation stopped: ${candidate.finishReason}`);
        }
      }
      
      if (!candidate.content) {
        logger.debug('Candidate structure:', JSON.stringify(candidate, null, 2));
        throw new Error('No content in Gemini API candidate');
      }
      
      if (!candidate.content.parts || !Array.isArray(candidate.content.parts) || candidate.content.parts.length === 0) {
        logger.debug('Content structure:', JSON.stringify(candidate.content, null, 2));
        throw new Error('No parts in Gemini API content');
      }
      
      if (!candidate.content.parts[0].text) {
        logger.debug('Parts structure:', JSON.stringify(candidate.content.parts, null, 2));
        throw new Error('No text in Gemini API response part');
      }
      
      const textContent = candidate.content.parts[0].text;
      logger.debug(`Raw Gemini response for ${baseFilename}:`, textContent);
      
      // Remove markdown code block if present
      let jsonString = textContent.trim();
      if (jsonString.startsWith('```')) {
        // Remove the first line (```json or ```)
        jsonString = jsonString.replace(/^```[a-zA-Z]*\n?/, '');
        // Remove the last line (```)
        jsonString = jsonString.replace(/```$/, '');
        jsonString = jsonString.trim();
      }

      let result;
      try {
        result = JSON.parse(jsonString);
      } catch (e) {
        logger.error(`Gemini response is not valid JSON for ${baseFilename}:`, jsonString);
        throw e;
      }
      
      if (!result) {
        throw new Error('Failed to extract valid JSON from Gemini response');
      }
      
      if (!result.title || !Array.isArray(result.keywords)) {
        throw new Error('Invalid response format from Gemini API - missing required fields');
      }
      
      logger.debug(`Successfully processed ${baseFilename} with Gemini`);
      return {
        filename: normalizedFilename,
        title: result.title,
        keywords: result.keywords,
        qualityScore: result.qualityScore
      };
    } catch (parseError) {
      logger.error(`Error parsing Gemini response for ${baseFilename}:`, parseError.message);
      logger.debug('Raw Gemini response text:', response.data?.candidates?.[0]?.content?.parts?.[0]?.text || 'No text content');
      return { 
        filename: normalizedFilename, 
        title: "Parsing Error", 
        keywords: ["parsing_error"], 
        qualityScore: 0 
      };
    }
  } catch (error) {
    logger.error(`Error processing ${baseFilename}:`, error.message);
    return { 
      filename: normalizedFilename, 
      title: "Processing Error", 
      keywords: ["processing_error"], 
      qualityScore: 0 
    };
  }
}

/**
 * Processes all images in a folder to generate metadata using Gemini API.
 * @param {string} folderPath - The path to the folder containing images.
 * @returns {Promise<Array<Object>>} - A promise resolving to an array of image metadata objects.
 */
async function processImages(folderPath) {
  // 1. Validate Configuration and Input Folder Path
  logger.info(`Starting image processing for folder: ${folderPath}`);
  validatePromptConfiguration();
  
  try {
    await validateFolderPath(folderPath);
  } catch (error) {
    logger.error(`Input validation failed: ${error.message}`);
    throw error;
  }

  // 2. Setup Output CSV File
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const outputPath = path.join(folderPath, `image_metadata_${timestamp}.csv`);
  const csvHeader = 'filename,title,keywords,quality_score\n';
  try {
    await fs.writeFile(outputPath, csvHeader);
    logger.info(`Output CSV file created: ${outputPath}`);
  } catch (error) {
    logger.error(`Failed to create output CSV file ${outputPath}:`, error);
    throw error;
  }

  // 3. Read and Filter Image Files
  let files;
  try {
    files = await fs.readdir(folderPath);
  } catch (error) {
    logger.error(`Failed to read directory: ${folderPath}`, error);
    throw error;
  }
  const imageFiles = files.filter(file => {
    const ext = path.extname(file).toLowerCase();
    return ['.jpg', '.jpeg', '.png'].includes(ext);
  });

  if (imageFiles.length === 0) {
    logger.warn(`No image files (.jpg, .jpeg, .png) found in ${folderPath}`);
    return [];
  }
  logger.info(`Found ${imageFiles.length} images to process.`);

  // 4. Process Images in Batches
  const allMetadata = [];
  const totalBatches = Math.ceil(imageFiles.length / BATCH_SIZE);

  for (let i = 0; i < imageFiles.length; i += BATCH_SIZE) {
    const batch = imageFiles.slice(i, i + BATCH_SIZE);
    const batchNumber = Math.floor(i / BATCH_SIZE) + 1;
    logger.info(`Processing batch ${batchNumber}/${totalBatches} (Size: ${batch.length})...`);

    // Process batch concurrently
    const batchPromises = batch.map(async (file) => {
      const imagePath = path.join(folderPath, file);
      logger.debug(`Processing ${file}...`);

      const metadata = await generateImageMetadata(file, imagePath);
      return metadata;
    });

    const batchResults = await Promise.all(batchPromises);
    const validBatchResults = batchResults.filter(result => result !== null);

    if (validBatchResults.length > 0) {
      await appendToCSV(validBatchResults, outputPath);
    }
    allMetadata.push(...validBatchResults);

    if (i + BATCH_SIZE < imageFiles.length && BATCH_DELAY_MS > 0) {
      logger.info(`Waiting ${BATCH_DELAY_MS}ms before next batch...`);
      await new Promise(resolve => setTimeout(resolve, BATCH_DELAY_MS));
    }
  }

  logger.info(`Image processing completed. ${allMetadata.length} images processed.`);
  logger.info(`Metadata saved to: ${outputPath}`);
  return allMetadata;
}

// Export the main function and potentially helpers if needed elsewhere
async function processUploadedImages(files, apiKey) {
  logger.info(`Starting processing for ${files.length} uploaded files.`);

  const allMetadata = [];
  const totalBatches = Math.ceil(files.length / BATCH_SIZE);

  for (let i = 0; i < files.length; i += BATCH_SIZE) {
    const batch = files.slice(i, i + BATCH_SIZE);
    const batchNumber = Math.floor(i / BATCH_SIZE) + 1;
    logger.info(`Processing batch ${batchNumber}/${totalBatches} (Size: ${batch.length})...`);

    const batchPromises = batch.map(file => {
      // file object from multer has `path` (temp path) and `originalname`
      return generateImageMetadata(file.originalname, file.path, apiKey);
    });

    const batchResults = await Promise.all(batchPromises);
    allMetadata.push(...batchResults.filter(result => result !== null));

    if (i + BATCH_SIZE < files.length && BATCH_DELAY_MS > 0) {
      logger.info(`Waiting ${BATCH_DELAY_MS}ms before next batch...`);
      await new Promise(resolve => setTimeout(resolve, BATCH_DELAY_MS));
    }
  }

  logger.info(`Processing completed for uploaded files. ${allMetadata.length} files processed.`);
  return allMetadata;
}
module.exports = { processImages, normalizeImageExtension, processUploadedImages };
