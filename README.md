# Adobe Keywords Generate

A Node.js application that automatically generates titles, keywords, and quality scores for stock photos using Google Gemini AI. Perfect for preparing images for Adobe Stock and other stock photography platforms.

## Features

- **AI-Powered Analysis**: Uses Google Gemini AI to analyze images and generate relevant metadata
- **Batch Processing**: Processes multiple images efficiently with configurable batch sizes
- **CSV Output**: Exports results in CSV format compatible with stock photo platforms
- **Multiple Formats**: Supports JPEG and PNG image formats
- **Quality Scoring**: Assigns quality scores (1-10) to help prioritize your best images

## Prerequisites

- Node.js (version 12 or higher)
- Google Gemini API key

## Installation

1. **Clone or download the project**
   ```bash
   git clone <repository-url>
   cd adobe-keywords-generate
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Set up environment variables**
   
   Create a `.env` file in the project root:
   ```bash
   cp .env.template .env
   ```
   
   Edit the `.env` file with your configuration:
   ```env
   # Gemini API Configuration
   GEMINI_API_KEY=your_gemini_api_key_here
   GEMINI_MODEL=gemini-2.5-flash
   
   # Processing Configuration (optional)
   BATCH_SIZE=10
   BATCH_DELAY_MS=1000
   
   # AI Prompts
   SYSTEM_PROMPT=You are an AI assistant that analyzes images and generates metadata for stock photos. You must respond with valid JSON containing: title, keywords (array of strings), and qualityScore (number 1-10).
   
   USER_PROMPT_TEMPLATE=Analyze this image and provide metadata in JSON format with: {"title": "descriptive title", "keywords": ["keyword1", "keyword2", ...], "qualityScore": 8}. Focus on visual content, composition, colors, subjects, and commercial appeal for stock photography.
   ```

## Getting a Gemini API Key

1. Go to [Google AI Studio](https://aistudio.google.com/)
2. Sign in with your Google account
3. Create a new project or select an existing one
4. Navigate to the API keys section
5. Generate a new API key
6. Copy the key to your `.env` file

## Usage

### Basic Usage

Run the application by providing a folder path containing your images:

```bash
node index.js /path/to/your/images
```

Or using npm:

```bash
npm run start -- /path/to/your/images
```

Add the `--force-ext` flag to force processing of files regardless of extension:

```bash
npm run start -- /path/to/your/images --force-ext
```

### Example

```bash
npm run start -- /Users/geneusdna/JjBot/images/JULY/28JUL/all --force-ext
```

This will:
1. Scan the `./my-photos` folder for image files
2. Process each image using Gemini AI
3. Generate a CSV file with metadata in the same folder

### Supported File Types

- `.jpg` / `.jpeg`
- `.png`

## Output

The application generates a timestamped CSV file in the same directory as your images:

**Filename format**: `image_metadata_YYYY-MM-DDTHH-MM-SS-sssZ.csv`

**CSV structure**:
```csv
filename,title,keywords,quality_score
photo1.jpeg,"Beautiful sunset over mountains","sunset;mountains;landscape;nature;golden hour",9
photo2.jpeg,"Business team meeting","business;meeting;teamwork;office;collaboration",7
```

## Configuration Options

### Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `GEMINI_API_KEY` | *required* | Your Google Gemini API key |
| `GEMINI_MODEL` | `gemini-2.5-flash` | Gemini model to use |
| `BATCH_SIZE` | `10` | Number of images to process simultaneously |
| `BATCH_DELAY_MS` | `1000` | Delay between batches (milliseconds) |
| `SYSTEM_PROMPT` | *required* | AI system instructions |
| `USER_PROMPT_TEMPLATE` | *required* | AI user prompt template |

### Customizing AI Prompts

You can customize how the AI analyzes your images by modifying the prompts in your `.env` file:

- **SYSTEM_PROMPT**: Sets the AI's role and response format
- **USER_PROMPT_TEMPLATE**: Provides specific instructions for image analysis

## Processing Details

- **Batch Processing**: Images are processed in configurable batches to respect API rate limits
- **Error Handling**: Failed images are logged but don't stop the entire process
- **Filename Normalization**: Output filenames are normalized to `.jpeg` extension
- **Quality Scores**: AI assigns scores from 1-10 based on commercial appeal

## Troubleshooting

### Common Issues

1. **"GEMINI_API_KEY is not set"**
   - Make sure your `.env` file exists and contains a valid API key

2. **"No image files found"**
   - Check that your folder contains `.jpg`, `.jpeg`, or `.png` files
   - Verify the folder path is correct

3. **API Rate Limits**
   - Increase `BATCH_DELAY_MS` in your `.env` file
   - Reduce `BATCH_SIZE` for slower processing

4. **Large Images**
   - The application automatically optimizes images for API transmission
   - Very large files may take longer to process

### Logs

The application provides detailed logging:
- `[INFO]` - General progress information
- `[WARN]` - Non-critical issues
- `[ERROR]` - Processing errors
- `[DEBUG]` - Detailed processing information

## Cost Considerations

- Google Gemini API charges per request
- Each image requires one API call
- Monitor your usage in Google AI Studio
- Consider using smaller batch sizes for cost control

## License

This project is licensed under the MIT License.

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Submit a pull request

## Support

For issues and questions:
1. Check the troubleshooting section above
2. Review the logs for error details
3. Create an issue in the project repository 