document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('metadata-form');
    const resultsBody = document.getElementById('results-body');
    const loader = document.getElementById('loader');

    form.addEventListener('submit', async (event) => {
        event.preventDefault();

        const apiKey = document.getElementById('api-key').value;
        const images = document.getElementById('image-files').files;

        if (!apiKey) {
            alert('Please enter your API key.');
            return;
        }

        if (images.length === 0) {
            alert('Please select at least one image.');
            return;
        }

        const formData = new FormData();
        formData.append('apiKey', apiKey);
        for (const image of images) {
            formData.append('images', image);
        }

        loader.style.display = 'block';
        resultsBody.innerHTML = '';

        try {
            const response = await fetch('/api/generate-metadata', {
                method: 'POST',
                body: formData,
            });

            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(errorData.error || 'An error occurred');
            }

            const metadata = await response.json();
            displayResults(metadata);

        } catch (error) {
            alert(`Error: ${error.message}`);
        } finally {
            loader.style.display = 'none';
        }
    });

    function displayResults(metadata) {
        if (!metadata || metadata.length === 0) {
            resultsBody.innerHTML = '<tr><td colspan="4">No results to display.</td></tr>';
            return;
        }

        for (const item of metadata) {
            const row = resultsBody.insertRow();
            row.insertCell(0).textContent = item.filename;
            row.insertCell(1).textContent = item.title;
            row.insertCell(2).textContent = Array.isArray(item.keywords) ? item.keywords.join(', ') : '';
            row.insertCell(3).textContent = item.qualityScore;
        }
    }
});
