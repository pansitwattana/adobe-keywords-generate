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
const geminiApiKeys = process.env.GEMINI_API_KEYS;
const geminiModel = process.env.GEMINI_MODEL || 'gemini-2.5-flash';

// Parse and validate API keys
let apiKeys = [];
if (geminiApiKeys) {
  // Support comma-separated list of API keys
  apiKeys = geminiApiKeys.split(',').map(key => key.trim()).filter(key => key.length > 0);
  logger.info(`Loaded ${apiKeys.length} API keys from GEMINI_API_KEYS`);
} else if (geminiApiKey) {
  // Fallback to single API key
  apiKeys = [geminiApiKey];
  logger.info('Using single API key from GEMINI_API_KEY');
} else {
  logger.error('No API keys found. Please add GEMINI_API_KEYS (comma-separated) or GEMINI_API_KEY in .env file.');
  process.exit(1);
}

if (apiKeys.length === 0) {
  logger.error('No valid API keys found. Please check your .env configuration.');
  process.exit(1);
}

// Key rotation state
let currentKeyIndex = 0;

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
 * Gets the current API key and rotates to the next one for subsequent calls.
 * @returns {string} - The current API key to use.
 */
function getCurrentApiKey() {
  const key = apiKeys[currentKeyIndex];
  currentKeyIndex = (currentKeyIndex + 1) % apiKeys.length;
  return key;
}

/**
 * Resets the API key rotation to start from the beginning.
 * Useful when you want to retry with the first key after going through all keys.
 */
function resetApiKeyRotation() {
  currentKeyIndex = 0;
}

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
 * Normalizes image filename extension, preserving the original extension if it's supported.
 * @param {string} filename - The original filename.
 * @param {string} [defaultExt='.jpeg'] - The default extension to use for unsupported extensions.
 * @param {string} [forceExt] - Optional extension to force for all filenames.
 * @returns {string} - The filename with the normalized extension.
 */
function normalizeImageExtension(filename, defaultExt = '.jpeg', forceExt = null) {
  const baseName = path.basename(filename, path.extname(filename));
  
  // If forceExt is provided, use it regardless of original extension
  if (forceExt) {
    return baseName + forceExt;
  }
  
  const originalExt = path.extname(filename).toLowerCase();
  
  // Preserve original extension if it's a supported image format
  const supportedExtensions = ['.jpg', '.jpeg', '.png'];
  if (supportedExtensions.includes(originalExt)) {
    return baseName + originalExt;
  }
  
  // Use default extension for unsupported or missing extensions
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
 * @param {string} [forceExt] - Optional extension to force for the filename.
 * @returns {Promise<Object>} The generated metadata object.
 */
async function generateImageMetadata(filename, imagePath, forceExt = null) {
  const normalizedFilename = normalizeImageExtension(filename, '.jpeg', forceExt);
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
        responseMimeType: "application/json",
        thinkingConfig: {
          thinkingBudget: -1,
        },
      }
    };

    // Try each API key until one succeeds or all fail
    let finalResult;
    let lastError;
    const maxRetries = apiKeys.length;
    
    for (let attempt = 0; attempt < maxRetries; attempt++) {
      const currentApiKey = getCurrentApiKey();
      const geminiEndpoint = `https://generativelanguage.googleapis.com/v1beta/models/${geminiModel}:generateContent?key=${currentApiKey}`;
      const keyIndex = (currentKeyIndex - 1 + apiKeys.length) % apiKeys.length;
      
      try {
        logger.debug(`Attempt ${attempt + 1}/${maxRetries} for ${baseFilename} with key index ${keyIndex + 1}`);
        const response = await axios.post(geminiEndpoint, geminiRequest, {
          headers: { 'Content-Type': 'application/json' }
        });
        
        logger.debug(`Gemini API call successful for ${baseFilename}, now parsing response...`);
        
        // Parse and validate the response immediately
        const geminiResult = response.data;
        
        // Detailed validation of response structure
        if (!geminiResult) {
          throw new Error('Empty response from Gemini API');
        }
        
        // Log full response for debugging when structure is unexpected
        if (!geminiResult.candidates || !Array.isArray(geminiResult.candidates) || geminiResult.candidates.length === 0) {
          logger.debug('Full Gemini response:', JSON.stringify(geminiResult, null, 2));
          throw new Error('No candidates in Gemini API response');
        }
        
        const candidate = geminiResult.candidates[0];
        
        // Check for safety filtering or content blocks
        if (candidate.finishReason && candidate.finishReason !== 'STOP') {
          logger.debug('Filtered candidate:', JSON.stringify(candidate, null, 2));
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
          logger.debug('Full candidate:', JSON.stringify(candidate, null, 2));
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
          logger.debug(`JSON parsing failed for ${baseFilename}:`, jsonString);
          throw new Error(`Invalid JSON response: ${e.message}`);
        }
        
        if (!result) {
          throw new Error('Failed to extract valid JSON from Gemini response');
        }
        
        if (!result.title || !Array.isArray(result.keywords)) {
          throw new Error('Invalid response format from Gemini API - missing required fields');
        }
        
        // Success! Return the result
        logger.debug(`Successfully processed ${baseFilename} with Gemini on attempt ${attempt + 1}`);
        finalResult = {
          filename: normalizedFilename,
          title: result.title,
          keywords: result.keywords,
          qualityScore: result.qualityScore
        };
        break; // Exit the retry loop on success
        
      } catch (error) {
        lastError = error;
        logger.warn(`API key ${keyIndex + 1} failed for ${baseFilename}: ${error.message}`);
        
        // Log more details for debugging
        if (error.response) {
          logger.debug(`HTTP ${error.response.status}: ${JSON.stringify(error.response.data, null, 2)}`);
        }
        
        // If this was the last attempt, we'll handle the error after the loop
        if (attempt === maxRetries - 1) {
          logger.error(`All ${maxRetries} API keys failed for ${baseFilename}`);
        }
      }
    }

    // If all keys failed, return error response
    if (!finalResult) {
      logger.error(`Gemini processing failed for ${baseFilename} after trying all keys:`, lastError.message);
      return { 
        filename: normalizedFilename, 
        title: "API Error", 
        keywords: ["api_error"], 
        qualityScore: 0 
      };
    }

    return finalResult;
  } catch (error) {
    // Handle any errors that occur outside the API retry loop (file reading, etc.)
    logger.error(`Unexpected error processing ${baseFilename}:`, error.message);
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
 * @param {string} [forceExt] - Optional extension to force for all filenames.
 * @returns {Promise<Array<Object>>} - A promise resolving to an array of image metadata objects.
 */
async function processImages(folderPath, forceExt = null) {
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

      const metadata = await generateImageMetadata(file, imagePath, forceExt);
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
module.exports = { 
  processImages, 
  normalizeImageExtension, 
  getCurrentApiKey, 
  resetApiKeyRotation 
};
