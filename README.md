# Stock Photo Metadata Generator

This application provides a web interface to generate titles, keywords, and quality scores for stock photos using the Gemini API.

## Features

-   **Web-based Interface**: Easy-to-use interface to upload images and generate metadata.
-   **Configurable API Key**: Enter your Gemini API key directly in the web UI.
-   **Batch Processing**: Upload multiple images at once.
-   **Instant Results**: View the generated metadata in a clean table format.

## Setup

1.  **Clone the repository:**
    ```bash
    git clone <repository-url>
    cd stock-photo-metadata-generator
    ```

2.  **Install dependencies:**
    ```bash
    npm install
    ```

3.  **Configure environment variables:**
    Create a `.env` file in the root of the project by copying the `.env.template` file.
    ```bash
    cp .env.template .env
    ```
    You can customize the prompts and batch settings in this file if needed. The `GEMINI_API_KEY` is no longer required in this file, as it is provided through the UI.

## Running the Application

1.  **Start the server:**
    ```bash
    npm start
    ```

2.  **Open the application:**
    Open your web browser and navigate to `http://localhost:3000`.

3.  **Generate Metadata:**
    -   Enter your Gemini API key in the input field.
    -   Click "Choose Files" to select one or more images.
    -   Click "Generate Metadata".
    -   The results will appear in the table below.