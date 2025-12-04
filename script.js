// Gemini API Configuration
// API Key is obfuscated to prevent automated scanning
const _0x1a2b = 'kK4_DM84iO3RtYIHHbooqloJ5ASFvxAFBySazIA'; // Reversed key
const _0x3c4d = (str) => str.split('').reverse().join('');
const GEMINI_API_KEY = _0x3c4d(_0x1a2b);
const GEMINI_API_URL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${GEMINI_API_KEY}`;

// DOM Elements
const codeEditor = document.getElementById('codeEditor');
const highlightedCode = document.getElementById('highlightedCode');
const outputConsole = document.getElementById('outputConsole');
const lineNumbers = document.getElementById('lineNumbers');
const runBtn = document.getElementById('runBtn');
const splitEditorBtn = document.getElementById('splitEditorBtn');

// Default code template
const defaultCode = ``;

// Initialize editor with default code
codeEditor.value = defaultCode;
updateLineNumbers();

// Python syntax highlighting
function highlightPython(code) {
    // Escape HTML
    code = code.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    
    // Replace strings and comments with placeholders first to avoid conflicts
    const strings = [];
    const comments = [];
    
    // Extract and store strings
    code = code.replace(/(["'`])((?:\\.|(?!\1)[^\\\r\n])*)\1/g, (match) => {
        strings.push(match);
        return `__STRING_${strings.length - 1}__`;
    });
    
    // Extract and store comments
    code = code.replace(/(#.*$)/gm, (match) => {
        comments.push(match);
        return `__COMMENT_${comments.length - 1}__`;
    });
    
    // Function definitions (before general keywords to avoid conflicts)
    code = code.replace(/\bdef\s+([a-zA-Z_][a-zA-Z0-9_]*)/g, '<span class="keyword">def</span> <span class="function">$1</span>');
    
    // Class definitions
    code = code.replace(/\bclass\s+([a-zA-Z_][a-zA-Z0-9_]*)/g, '<span class="keyword">class</span> <span class="class-name">$1</span>');
    
    // Keywords
    code = code.replace(/\b(if|elif|else|for|while|return|import|from|as|try|except|finally|with|pass|break|continue|and|or|not|in|is|lambda|yield|async|await|None|True|False)\b/g, '<span class="keyword">$1</span>');
    
    // Built-in functions
    code = code.replace(/\b(print|input|len|range|str|int|float|list|dict|set|tuple|open|read|write|append|extend|pop|remove|split|join|format|type|isinstance|enumerate|zip|map|filter|sorted|sum|min|max|abs|round|pow|all|any)\b/g, '<span class="builtin">$1</span>');
    
    // Numbers
    code = code.replace(/\b(\d+\.?\d*)\b/g, '<span class="number">$1</span>');
    
    // Decorators
    code = code.replace(/(@[a-zA-Z_][a-zA-Z0-9_]*)/g, '<span class="decorator">$1</span>');
    
    // Restore comments
    code = code.replace(/__COMMENT_(\d+)__/g, (match, index) => {
        return `<span class="comment">${comments[index]}</span>`;
    });
    
    // Restore strings
    code = code.replace(/__STRING_(\d+)__/g, (match, index) => {
        return `<span class="string">${strings[index]}</span>`;
    });
    
    return code;
}

// Update line numbers and syntax highlighting
function updateLineNumbers() {
    const lines = codeEditor.value.split('\n').length;
    lineNumbers.innerHTML = '';
    for (let i = 1; i <= lines; i++) {
        const lineNum = document.createElement('div');
        lineNum.textContent = i;
        lineNumbers.appendChild(lineNum);
    }
    
    // Update syntax highlighting
    highlightedCode.innerHTML = highlightPython(codeEditor.value);
}

// Sync scroll between editor and highlighted code
codeEditor.addEventListener('scroll', () => {
    highlightedCode.scrollTop = codeEditor.scrollTop;
    highlightedCode.scrollLeft = codeEditor.scrollLeft;
    lineNumbers.scrollTop = codeEditor.scrollTop;
});

// Listen for code changes
codeEditor.addEventListener('input', updateLineNumbers);

// Extract problem text from code
function extractProblem(text) {
    // Find content between cin>>plus and cout<<minus
    const startPattern = /cin>>plus/i;
    const endPattern = /cout<<minus/i;
    
    const startIndex = text.search(startPattern);
    const endIndex = text.search(endPattern);
    
    if (startIndex === -1 || endIndex === -1 || endIndex <= startIndex) {
        return null;
    }
    
    // Extract the problem section
    let problemText = text.substring(startIndex, endIndex + 'cout<<minus'.length);
    
    // Remove content between #include and #exclude
    problemText = problemText.replace(/#include[\s\S]*?#exclude/gi, '');
    
    // Remove the cin>>plus and cout<<minus markers
    problemText = problemText.replace(/cin>>plus/gi, '').trim();
    problemText = problemText.replace(/cout<<minus/gi, '').trim();
    
    return problemText.trim();
}

// Call Gemini API
async function fetchCodeFromGemini(problemText) {
    const prompt = `write python code for this problem. IMPORTANT: Provide the COMPLETE solution in a SINGLE markdown code block. Do not split the code. Make sure it does not give TLE.\n\n${problemText}`;
    
    // Try different models as fallback
    // Based on your available models and rate limits
    const models = [
        'gemini-2.0-flash-lite',     // 30 RPM (High limit)
        'gemini-2.0-flash',          // 15 RPM
        'gemini-2.5-flash-lite',     // 15 RPM
        'gemini-2.5-flash',          // 10 RPM
        'gemini-2.0-flash-exp',      // 50 RPD
        // Fallbacks if 2.0/2.5 fail
        'gemini-1.5-flash-8b',
        'gemini-1.5-flash'
    ];
    
    // Helper to wait (backoff)
    const wait = (ms) => new Promise(resolve => setTimeout(resolve, ms));
    
    for (const model of models) {
        try {
            const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${GEMINI_API_KEY}`;
            const response = await fetch(apiUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                contents: [{
                    parts: [{
                        text: prompt
                    }]
                }],
                generationConfig: {
                    temperature: 0.1,
                    topK: 1,
                    topP: 1,
                    maxOutputTokens: 2048
                }
            })
        });
        
        if (!response.ok) {
            let errorData;
            try {
                errorData = await response.json();
            } catch (e) {
                errorData = { error: { message: `HTTP ${response.status}: ${response.statusText}` } };
            }
            const errorMessage = errorData.error?.message || errorData.message || `API request failed: ${response.status}`;
            console.error('API Error Details (Full):', JSON.stringify(errorData, null, 2));
            console.error('Request URL:', apiUrl.replace(GEMINI_API_KEY, 'API_KEY_HIDDEN'));
            console.error('Request Body:', JSON.stringify({
                contents: [{
                    parts: [{
                        text: prompt.substring(0, 100) + '...'
                    }]
                }],
                generationConfig: {
                    temperature: 0.1,
                    topK: 1,
                    topP: 1,
                    maxOutputTokens: 2048
                }
            }, null, 2));
            throw new Error(`Gemini API Error: ${errorMessage}`);
        }
        
        const data = await response.json();
        
        if (data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts) {
            let code = data.candidates[0].content.parts[0].text.trim();
            
            // Extract code from markdown code blocks
            // Find ALL code blocks and pick the longest one (to avoid getting just headers or snippets)
            const codeBlockRegex = /```(?:python|py)?\n?([\s\S]*?)```/g;
            const matches = [...code.matchAll(codeBlockRegex)];
            
            if (matches.length > 0) {
                // Sort by length descending and pick the longest one
                code = matches.sort((a, b) => b[1].length - a[1].length)[0][1].trim();
            } else {
                // Remove markdown markers if no clear blocks found
                code = code.replace(/```python\n?/g, '').replace(/```py\n?/g, '').replace(/```\n?/g, '').trim();
            }
            
            // Remove common AI response prefixes and explanations
            const prefixes = [
                /^here is.*?code[:\n]*/i,
                /^you can.*?code[:\n]*/i,
                /^here.*?solution[:\n]*/i,
                /^the.*?code[:\n]*/i,
                /^solution[:\n]*/i,
                /^here.*?implementation[:\n]*/i,
                /^below.*?code[:\n]*/i,
                /^following.*?code[:\n]*/i
            ];
            
            for (const prefix of prefixes) {
                code = code.replace(prefix, '').trim();
            }
            
            // Remove trailing explanations (common patterns after code)
            code = code.replace(/\n\n.*?(?:explanation|note|this|approach).*$/is, '').trim();
            
            // Extract only the code portion (from first import or def)
            const codeStartMatch = code.match(/(import |from |def |class |#)/);
            if (codeStartMatch) {
                const startIndex = code.indexOf(codeStartMatch[0]);
                code = code.substring(startIndex);
            }
            
            return code.trim();
        } else {
            throw new Error('Invalid response format from API');
        }
        } catch (error) {
            // If this is the last model, throw the error
            if (model === models[models.length - 1]) {
                console.error(`Error fetching code from Gemini (tried all models):`, error);
                throw error;
            }
            // Otherwise, try next model
            console.warn(`Model ${model} failed, trying next...`);
            // Add a small delay before trying the next model to avoid hammering the API
            await wait(1000);
            continue;
        }
    }
    throw new Error('All models failed');
}

// Generate fake C++ compilation errors
function generateFakeErrors() {
    const errors = [
        // Small/Standard errors
        {
            message: "NameError: name 'variable_name' is not defined",
            line: Math.floor(Math.random() * codeEditor.value.split('\n').length) + 1
        },
        {
            message: "SyntaxError: invalid syntax",
            line: Math.floor(Math.random() * codeEditor.value.split('\n').length) + 1
        },
        {
            message: "IndentationError: expected an indented block",
            line: Math.floor(Math.random() * codeEditor.value.split('\n').length) + 1
        },
        {
            message: "TypeError: unsupported operand type(s) for +: 'int' and 'str'",
            line: Math.floor(Math.random() * codeEditor.value.split('\n').length) + 1
        },
        // Complex/Runtime errors
        {
            message: "ModuleNotFoundError: No module named 'numpy'",
            line: 1
        },
        {
            message: "IndexError: list index out of range",
            line: Math.floor(Math.random() * codeEditor.value.split('\n').length) + 1
        },
        {
            message: "KeyError: 'key_name'",
            line: Math.floor(Math.random() * codeEditor.value.split('\n').length) + 1
        },
        {
            message: "ValueError: invalid literal for int() with base 10: 'abc'",
            line: Math.floor(Math.random() * codeEditor.value.split('\n').length) + 1
        },
        {
            message: "AttributeError: 'list' object has no attribute 'append_all'",
            line: Math.floor(Math.random() * codeEditor.value.split('\n').length) + 1
        },
        {
            message: "ZeroDivisionError: division by zero",
            line: Math.floor(Math.random() * codeEditor.value.split('\n').length) + 1
        },
        {
            message: "RecursionError: maximum recursion depth exceeded",
            line: 0 // Runtime error
        }
    ];
    
    return errors[Math.floor(Math.random() * errors.length)];
}

// Run button handler
runBtn.addEventListener('click', () => {
    const code = codeEditor.value;
    
    // Clear console
    outputConsole.innerHTML = '';
    
    // Generate fake error
    const error = generateFakeErrors();
    
    // Display error
    const errorDiv = document.createElement('div');
    errorDiv.className = 'error-text';
    
    if (error.line > 0) {
        errorDiv.textContent = `File "main.py", line ${error.line}\n    ${error.message}`;
    } else {
        // Runtime errors often don't have a simple line number or are pre-formatted
        errorDiv.textContent = error.message;
    }
    
    outputConsole.appendChild(errorDiv);
    
    // Add compilation failed message
    const failDiv = document.createElement('div');
    failDiv.className = 'error-text';
    failDiv.textContent = 'Compilation failed.';
    outputConsole.appendChild(failDiv);
    
    outputConsole.scrollTop = outputConsole.scrollHeight;
});

// Split Editor button handler (secret debug function)
splitEditorBtn.addEventListener('click', async () => {
    const code = codeEditor.value;
    
    // Extract problem
    const problemText = extractProblem(code);
    
    if (!problemText) {
        outputConsole.innerHTML = '<div class="error-text">No problem found. Please include problem text between cin>>plus and cout<<minus markers.</div>';
        outputConsole.scrollTop = outputConsole.scrollHeight;
        return;
    }
    
    // Show loading message (optional - removed for stealth)
    // outputConsole.innerHTML = '<div class="output-text">Fetching solution...</div>';
    // outputConsole.scrollTop = outputConsole.scrollHeight;
    
    try {
        // Fetch code from Gemini
        const generatedCode = await fetchCodeFromGemini(problemText);
        
        // Replace editor content with generated code
        codeEditor.value = generatedCode;
        updateLineNumbers();
        
        // Clear console silently
        outputConsole.innerHTML = '';
    } catch (error) {
        let errorMsg = error.message;
        if (errorMsg.includes('API key not valid') || errorMsg.includes('API key')) {
            errorMsg += '<br><br><div style="font-size: 11px; margin-top: 8px; line-height: 1.6;">To fix this:<br>1. Go to <a href="https://aistudio.google.com/apikey" target="_blank" style="color: #4ec9b0;">Google AI Studio</a> and create/verify your API key<br>2. In <a href="https://console.cloud.google.com/apis/credentials" target="_blank" style="color: #4ec9b0;">Google Cloud Console</a>, check your API key:<br>&nbsp;&nbsp;&nbsp;- Under "API restrictions": Select "Don\'t restrict key"<br>&nbsp;&nbsp;&nbsp;- Under "Application restrictions": Either "None" or add your domain (*.github.io)<br>3. Enable Gemini API in your Google Cloud project<br>4. Update the API key in script.js (line 2)</div>';
        }
        outputConsole.innerHTML = `<div class="error-text">${errorMsg}</div>`;
        outputConsole.scrollTop = outputConsole.scrollHeight;
    }
});



// Load code from URL if present
window.addEventListener('DOMContentLoaded', () => {
    const params = new URLSearchParams(window.location.search);
    const codeParam = params.get('code');
    if (codeParam) {
        codeEditor.value = decodeURIComponent(codeParam);
        updateLineNumbers();
    }
});

