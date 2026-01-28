const Tesseract = require('tesseract.js');
const sharp = require('sharp');
const fs = require('fs').promises;
const path = require('path');
const logger = require('../utils/logger');

/**
 * Tesseract OCR Service
 * Extracts text from images using Tesseract.js
 * Specialized for bill/receipt scanning
 */

/**
 * Preprocess image for better OCR accuracy
 * @param {String} imagePath - Path to the image file
 * @returns {String} - Path to preprocessed image
 */
const preprocessImage = async (imagePath) => {
  try {
    const outputPath = imagePath.replace(
      path.extname(imagePath),
      '_processed' + path.extname(imagePath)
    );

    await sharp(imagePath)
      .resize(2000, 2000, { 
        fit: 'inside',
        withoutEnlargement: true 
      })
      .grayscale()
      .normalize()
      .sharpen()
      .toFile(outputPath);

    logger.info(`Image preprocessed: ${outputPath}`);
    return outputPath;
  } catch (error) {
    logger.error(`Image preprocessing failed: ${error.message}`);
    // Return original path if preprocessing fails
    return imagePath;
  }
};

/**
 * Extract text from image using Tesseract
 * @param {String} imagePath - Path to the image file
 * @param {String} language - OCR language (default: 'eng')
 * @returns {Object} - Extracted text and confidence
 */
const extractTextFromImage = async (imagePath, language = 'eng') => {
  try {
    logger.info(`Starting OCR for image: ${imagePath}`);

    // Preprocess image for better accuracy
    const processedPath = await preprocessImage(imagePath);

    // Perform OCR
    const result = await Tesseract.recognize(
      processedPath,
      language,
      {
        logger: (m) => {
          if (m.status === 'recognizing text') {
            logger.debug(`OCR Progress: ${Math.round(m.progress * 100)}%`);
          }
        }
      }
    );

    // Clean up processed image if it's different from original
    if (processedPath !== imagePath) {
      try {
        await fs.unlink(processedPath);
      } catch (err) {
        logger.warn(`Failed to delete processed image: ${err.message}`);
      }
    }

    logger.info(`OCR completed with confidence: ${result.data.confidence}%`);

    return {
      text: result.data.text,
      confidence: result.data.confidence,
      words: result.data.words,
      lines: result.data.lines
    };
  } catch (error) {
    logger.error(`OCR extraction failed: ${error.message}`);
    throw new Error('Failed to extract text from image');
  }
};

/**
 * Extract expense details from bill/receipt text
 * @param {String} text - OCR extracted text
 * @returns {Object} - Parsed expense details
 */
const parseExpenseFromText = (text) => {
  const parsed = {
    amount: null,
    date: null,
    merchant: null,
    items: [],
    category: null,
    confidence: 0
  };

  // Clean and normalize text
  const normalizedText = text
    .replace(/\n+/g, '\n')
    .replace(/\s+/g, ' ')
    .trim();

  // Extract amount (various patterns)
  const amountPatterns = [
    /total[:\s]*\$?\s*(\d+\.?\d*)/i,
    /amount[:\s]*\$?\s*(\d+\.?\d*)/i,
    /grand total[:\s]*\$?\s*(\d+\.?\d*)/i,
    /sum[:\s]*\$?\s*(\d+\.?\d*)/i,
    /\$\s*(\d+\.?\d{2})/,
    /(\d+\.?\d{2})\s*(?:USD|INR|EUR|GBP)/i
  ];

  for (const pattern of amountPatterns) {
    const match = normalizedText.match(pattern);
    if (match) {
      const extractedAmount = parseFloat(match[1]);
      if (extractedAmount > 0 && extractedAmount < 1000000) {
        parsed.amount = extractedAmount;
        parsed.confidence += 25;
        break;
      }
    }
  }

  // Extract date (various formats)
  const datePatterns = [
    /(\d{1,2}[-/]\d{1,2}[-/]\d{2,4})/,
    /(\d{4}[-/]\d{1,2}[-/]\d{1,2})/,
    /(\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{2,4})/i,
    /date[:\s]*(\d{1,2}[-/]\d{1,2}[-/]\d{2,4})/i
  ];

  for (const pattern of datePatterns) {
    const match = normalizedText.match(pattern);
    if (match) {
      try {
        const dateStr = match[1];
        const parsedDate = new Date(dateStr);
        if (parsedDate && !isNaN(parsedDate.getTime())) {
          parsed.date = parsedDate;
          parsed.confidence += 20;
          break;
        }
      } catch (err) {
        continue;
      }
    }
  }

  // If no date found, use current date
  if (!parsed.date) {
    parsed.date = new Date();
  }

  // Extract merchant name (usually at the top)
  const lines = normalizedText.split('\n').filter(line => line.trim().length > 0);
  if (lines.length > 0) {
    // Look for merchant name in first 3 lines
    for (let i = 0; i < Math.min(3, lines.length); i++) {
      const line = lines[i].trim();
      // Skip lines with just numbers or dates
      if (!/^\d+/.test(line) && line.length > 3 && line.length < 50) {
        parsed.merchant = line;
        parsed.confidence += 15;
        break;
      }
    }
  }

  // Try to determine category based on merchant name or keywords
  parsed.category = inferCategory(normalizedText);
  if (parsed.category) {
    parsed.confidence += 10;
  }

  // Extract individual items (simple pattern)
  const itemPatterns = /([a-z\s]+)\s+\$?(\d+\.?\d{2})/gi;
  let itemMatch;
  while ((itemMatch = itemPatterns.exec(normalizedText)) !== null) {
    const itemName = itemMatch[1].trim();
    const itemPrice = parseFloat(itemMatch[2]);
    if (itemName.length > 2 && itemPrice > 0 && itemPrice < 10000) {
      parsed.items.push({
        name: itemName,
        price: itemPrice
      });
    }
  }

  // Normalize confidence to 0-100
  parsed.confidence = Math.min(100, parsed.confidence);

  return parsed;
};

/**
 * Infer expense category from text
 * @param {String} text - Text to analyze
 * @returns {String|null} - Inferred category
 */
const inferCategory = (text) => {
  const lowerText = text.toLowerCase();

  const categoryKeywords = {
    'Food & Dining': ['restaurant', 'cafe', 'coffee', 'pizza', 'burger', 'food', 'dining', 'meal', 'breakfast', 'lunch', 'dinner'],
    'Groceries': ['grocery', 'supermarket', 'walmart', 'costco', 'market', 'fresh', 'vegetables', 'fruits'],
    'Transportation': ['uber', 'lyft', 'taxi', 'gas', 'fuel', 'parking', 'toll', 'metro', 'bus', 'train'],
    'Shopping': ['mall', 'store', 'shop', 'retail', 'amazon', 'clothing', 'shoes', 'fashion'],
    'Entertainment': ['movie', 'cinema', 'theatre', 'concert', 'game', 'ticket', 'entertainment'],
    'Healthcare': ['pharmacy', 'hospital', 'clinic', 'medical', 'doctor', 'medicine', 'health'],
    'Bills & Utilities': ['electric', 'water', 'internet', 'phone', 'utility', 'bill'],
    'Education': ['school', 'university', 'college', 'book', 'course', 'tuition'],
    'Travel': ['hotel', 'airline', 'flight', 'booking', 'travel', 'vacation']
  };

  for (const [category, keywords] of Object.entries(categoryKeywords)) {
    for (const keyword of keywords) {
      if (lowerText.includes(keyword)) {
        return category;
      }
    }
  }

  return 'Others';
};

/**
 * Process bill image and extract expense details
 * @param {String} imagePath - Path to bill/receipt image
 * @returns {Object} - Extracted expense details
 */
const processBillImage = async (imagePath) => {
  try {
    logger.info(`Processing bill image: ${imagePath}`);

    // Extract text using OCR
    const ocrResult = await extractTextFromImage(
      imagePath,
      process.env.OCR_LANGUAGE || 'eng'
    );

    // Parse expense details from text
    const expenseDetails = parseExpenseFromText(ocrResult.text);

    // Add OCR metadata
    expenseDetails.ocrConfidence = ocrResult.confidence;
    expenseDetails.rawText = ocrResult.text;

    // Check if extraction was successful
    const threshold = parseInt(process.env.OCR_CONFIDENCE_THRESHOLD) || 60;
    expenseDetails.isReliable = 
      expenseDetails.confidence >= threshold && 
      expenseDetails.amount !== null;

    logger.info(`Bill processing completed. Amount: ${expenseDetails.amount}, Confidence: ${expenseDetails.confidence}%`);

    return expenseDetails;
  } catch (error) {
    logger.error(`Bill processing failed: ${error.message}`);
    throw error;
  }
};

/**
 * Validate and clean extracted expense data
 * @param {Object} expenseData - Extracted expense data
 * @returns {Object} - Validated and cleaned data
 */
const validateExpenseData = (expenseData) => {
  const validated = {
    amount: null,
    date: new Date(),
    category: 'Others',
    merchant: null,
    confidence: 0,
    needsReview: false
  };

  // Validate amount
  if (expenseData.amount && 
      typeof expenseData.amount === 'number' && 
      expenseData.amount > 0 && 
      expenseData.amount < 1000000) {
    validated.amount = parseFloat(expenseData.amount.toFixed(2));
  } else {
    validated.needsReview = true;
  }

  // Validate date
  if (expenseData.date instanceof Date && !isNaN(expenseData.date)) {
    validated.date = expenseData.date;
  }

  // Validate category
  if (expenseData.category) {
    validated.category = expenseData.category;
  }

  // Validate merchant
  if (expenseData.merchant && typeof expenseData.merchant === 'string') {
    validated.merchant = expenseData.merchant.substring(0, 100);
  }

  // Copy confidence
  validated.confidence = expenseData.confidence || 0;

  // Mark for review if confidence is low
  if (validated.confidence < 60) {
    validated.needsReview = true;
  }

  return validated;
};

module.exports = {
  extractTextFromImage,
  parseExpenseFromText,
  processBillImage,
  validateExpenseData,
  inferCategory,
  preprocessImage
};