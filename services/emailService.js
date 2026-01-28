const nodemailer = require('nodemailer');
const handlebars = require('handlebars');
const fs = require('fs').promises;
const path = require('path');
const logger = require('../utils/logger');

/**
 * Email Service using Nodemailer
 * 100% FREE email delivery for OTP and notifications
 * Supports Gmail, Outlook, and custom SMTP
 */

/**
 * Create Email Transporter
 */
const createTransporter = () => {
  const config = {
    host: process.env.EMAIL_HOST,
    port: parseInt(process.env.EMAIL_PORT),
    secure: process.env.EMAIL_PORT === '465', // true for 465, false for other ports
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASSWORD
    },
    tls: {
      rejectUnauthorized: false // For development
    }
  };

  // Use service shortcuts if available
  if (process.env.EMAIL_SERVICE && process.env.EMAIL_SERVICE !== 'custom') {
    config.service = process.env.EMAIL_SERVICE;
  }

  return nodemailer.createTransport(config);

};

const transporter = createTransporter();

/**
 * Verify Email Configuration
 */
const verifyEmailConfig = async () => {
  try {
    await transporter.verify();
    logger.info('Email service is ready to send emails');
    return true;
  } catch (error) {
    logger.error(`Email configuration error: ${error.message}`);
    return false;
  }
};

/**
 * Send Email
 * @param {Object} options - Email options
 * @param {String} options.to - Recipient email
 * @param {String} options.subject - Email subject
 * @param {String} options.html - HTML content
 * @param {String} options.text - Plain text content
 * @returns {Object} - Send result
 */
const sendEmail = async ({ to, subject, html, text }) => {
  try {
    const mailOptions = {
      from: process.env.EMAIL_FROM || process.env.EMAIL_USER,
      to,
      subject,
      html,
      text: text || html.replace(/<[^>]*>/g, '') // Strip HTML for text version
    };

    const info = await transporter.sendMail(mailOptions);
    
    logger.info(`Email sent to ${to}: ${info.messageId}`);
    
    return {
      success: true,
      messageId: info.messageId,
      response: info.response
    };
  } catch (error) {
    logger.error(`Failed to send email to ${to}: ${error.message}`);
    throw new Error(`Email delivery failed: ${error.message}`);
  }
};

/**
 * Send OTP Email
 * @param {String} to - Recipient email
 * @param {String} otp - OTP code
 * @param {String} userName - User's name
 * @param {String} type - OTP type (registration, login, password_reset)
 * @returns {Object} - Send result
 */
const sendOTPEmail = async (to, otp, userName, type = 'verification') => {
  const otpType = {
    registration: 'Registration',
    login: 'Login',
    password_reset: 'Password Reset'
  }[type] || 'Verification';

  const subject = `Your ${otpType} OTP Code - Expense Management`;
  
  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <style>
        body {
          font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
          line-height: 1.6;
          color: #333;
          background-color: #f4f4f4;
          margin: 0;
          padding: 0;
        }
        .container {
          max-width: 600px;
          margin: 30px auto;
          background: white;
          border-radius: 10px;
          overflow: hidden;
          box-shadow: 0 4px 6px rgba(0,0,0,0.1);
        }
        .header {
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          color: white;
          padding: 30px;
          text-align: center;
        }
        .header h1 {
          margin: 0;
          font-size: 28px;
        }
        .content {
          padding: 40px 30px;
        }
        .otp-box {
          background: #f8f9fa;
          border: 2px dashed #667eea;
          border-radius: 8px;
          padding: 25px;
          text-align: center;
          margin: 30px 0;
        }
        .otp-code {
          font-size: 36px;
          font-weight: bold;
          color: #667eea;
          letter-spacing: 8px;
          margin: 15px 0;
        }
        .info-box {
          background: #fff3cd;
          border-left: 4px solid #ffc107;
          padding: 15px;
          margin: 20px 0;
          border-radius: 4px;
        }
        .warning {
          background: #f8d7da;
          border-left: 4px solid #dc3545;
          color: #721c24;
          padding: 15px;
          margin: 20px 0;
          border-radius: 4px;
        }
        .footer {
          background: #f8f9fa;
          padding: 20px;
          text-align: center;
          color: #6c757d;
          font-size: 14px;
        }
        .button {
          display: inline-block;
          padding: 12px 30px;
          background: #667eea;
          color: white !important;
          text-decoration: none;
          border-radius: 5px;
          margin: 20px 0;
        }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h1>🔐 ${otpType} Code</h1>
        </div>
        <div class="content">
          <p>Hello <strong>${userName}</strong>,</p>
          <p>You requested a ${otpType.toLowerCase()} code for your Expense Management account.</p>
          
          <div class="otp-box">
            <p style="margin: 0; color: #666; font-size: 14px;">Your verification code is:</p>
            <div class="otp-code">${otp}</div>
            <p style="margin: 10px 0 0 0; color: #666; font-size: 14px;">Valid for ${process.env.OTP_EXPIRY_MINUTES || 10} minutes</p>
          </div>

          <div class="info-box">
            <strong>⏱️ Important:</strong> This code will expire in ${process.env.OTP_EXPIRY_MINUTES || 10} minutes. Please use it immediately.
          </div>

          <div class="warning">
            <strong>🔒 Security Notice:</strong> Never share this code with anyone. Our team will never ask for your OTP.
          </div>

          <p>If you didn't request this code, please ignore this email or contact our support team if you have concerns.</p>
          
          <p style="margin-top: 30px;">Best regards,<br><strong>Expense Management Team</strong></p>
        </div>
        <div class="footer">
          <p>This is an automated message, please do not reply to this email.</p>
          <p>&copy; ${new Date().getFullYear()} Expense Management System. All rights reserved.</p>
        </div>
      </div>
    </body>
    </html>
  `;

  return await sendEmail({ to, subject, html });
};

/**
 * Send Welcome Email
 * @param {String} to - Recipient email
 * @param {String} userName - User's name
 */
const sendWelcomeEmail = async (to, userName) => {
  const subject = 'Welcome to Expense Management System! 🎉';
  
  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <style>
        body {
          font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
          line-height: 1.6;
          color: #333;
          background-color: #f4f4f4;
        }
        .container {
          max-width: 600px;
          margin: 30px auto;
          background: white;
          border-radius: 10px;
          overflow: hidden;
          box-shadow: 0 4px 6px rgba(0,0,0,0.1);
        }
        .header {
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          color: white;
          padding: 40px 30px;
          text-align: center;
        }
        .content {
          padding: 40px 30px;
        }
        .feature {
          background: #f8f9fa;
          padding: 15px;
          margin: 15px 0;
          border-radius: 8px;
          border-left: 4px solid #667eea;
        }
        .footer {
          background: #f8f9fa;
          padding: 20px;
          text-align: center;
          color: #6c757d;
          font-size: 14px;
        }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h1>🎉 Welcome Aboard!</h1>
        </div>
        <div class="content">
          <h2>Hi ${userName}! 👋</h2>
          <p>Welcome to <strong>Expense Management System</strong>! We're excited to have you on board.</p>
          
          <p>Your account has been successfully created. Here's what you can do:</p>

          <div class="feature">
            <strong>💰 Track Expenses</strong><br>
            Add and manage your expenses with ease
          </div>

          <div class="feature">
            <strong>📊 View Reports</strong><br>
            Get insights into your spending patterns
          </div>

          <div class="feature">
            <strong>📱 WhatsApp Integration</strong><br>
            Add expenses directly via WhatsApp bot
          </div>

          <div class="feature">
            <strong>📸 Bill Scanning</strong><br>
            Upload bill photos and we'll extract the details
          </div>

          <div class="feature">
            <strong>📍 Location Tracking</strong><br>
            Automatic location tagging for your expenses
          </div>

          <p style="margin-top: 30px;">Ready to get started? <a href="${process.env.CLIENT_URL}/dashboard" style="color: #667eea;">Login to your dashboard</a></p>

          <p>Need help? Feel free to reach out to our support team.</p>

          <p style="margin-top: 30px;">Happy expense tracking!<br><strong>The Expense Management Team</strong></p>
        </div>
        <div class="footer">
          <p>&copy; ${new Date().getFullYear()} Expense Management System. All rights reserved.</p>
        </div>
      </div>
    </body>
    </html>
  `;

  return await sendEmail({ to, subject, html });
};

/**
 * Send Password Reset Email
 * @param {String} to - Recipient email
 * @param {String} userName - User's name
 * @param {String} resetToken - Password reset token
 */
const sendPasswordResetEmail = async (to, userName, resetToken) => {
  const resetUrl = `${process.env.CLIENT_URL}/reset-password?token=${resetToken}`;
  const subject = 'Password Reset Request - Expense Management';
  
  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <style>
        body {
          font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
          line-height: 1.6;
          color: #333;
          background-color: #f4f4f4;
        }
        .container {
          max-width: 600px;
          margin: 30px auto;
          background: white;
          border-radius: 10px;
          overflow: hidden;
          box-shadow: 0 4px 6px rgba(0,0,0,0.1);
        }
        .header {
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          color: white;
          padding: 30px;
          text-align: center;
        }
        .content {
          padding: 40px 30px;
        }
        .button {
          display: inline-block;
          padding: 15px 40px;
          background: #667eea;
          color: white !important;
          text-decoration: none;
          border-radius: 5px;
          margin: 20px 0;
          text-align: center;
        }
        .warning {
          background: #f8d7da;
          border-left: 4px solid #dc3545;
          color: #721c24;
          padding: 15px;
          margin: 20px 0;
          border-radius: 4px;
        }
        .footer {
          background: #f8f9fa;
          padding: 20px;
          text-align: center;
          color: #6c757d;
          font-size: 14px;
        }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h1>🔐 Password Reset</h1>
        </div>
        <div class="content">
          <p>Hello <strong>${userName}</strong>,</p>
          <p>We received a request to reset your password for your Expense Management account.</p>
          
          <p style="text-align: center;">
            <a href="${resetUrl}" class="button">Reset Your Password</a>
          </p>

          <p>Or copy and paste this link into your browser:</p>
          <p style="background: #f8f9fa; padding: 10px; border-radius: 4px; word-break: break-all; font-size: 12px;">
            ${resetUrl}
          </p>

          <div class="warning">
            <strong>⚠️ Important:</strong> This link will expire in 1 hour. If you didn't request a password reset, please ignore this email or contact support if you have concerns.
          </div>

          <p style="margin-top: 30px;">Best regards,<br><strong>Expense Management Team</strong></p>
        </div>
        <div class="footer">
          <p>This is an automated message, please do not reply to this email.</p>
          <p>&copy; ${new Date().getFullYear()} Expense Management System. All rights reserved.</p>
        </div>
      </div>
    </body>
    </html>
  `;

  return await sendEmail({ to, subject, html });
};

/**
 * Send Expense Report Email
 * @param {String} to - Recipient email
 * @param {String} userName - User's name
 * @param {Object} reportData - Report data
 */
const sendExpenseReportEmail = async (to, userName, reportData) => {
  const subject = `Your Expense Report - ${reportData.period || 'Monthly'}`;
  
  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <style>
        body {
          font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
          line-height: 1.6;
          color: #333;
          background-color: #f4f4f4;
        }
        .container {
          max-width: 600px;
          margin: 30px auto;
          background: white;
          border-radius: 10px;
          overflow: hidden;
          box-shadow: 0 4px 6px rgba(0,0,0,0.1);
        }
        .header {
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          color: white;
          padding: 30px;
          text-align: center;
        }
        .content {
          padding: 40px 30px;
        }
        .stats {
          display: table;
          width: 100%;
          margin: 20px 0;
        }
        .stat-item {
          background: #f8f9fa;
          padding: 20px;
          margin: 10px 0;
          border-radius: 8px;
          border-left: 4px solid #667eea;
        }
        .footer {
          background: #f8f9fa;
          padding: 20px;
          text-align: center;
          color: #6c757d;
          font-size: 14px;
        }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h1>📊 Expense Report</h1>
        </div>
        <div class="content">
          <p>Hello <strong>${userName}</strong>,</p>
          <p>Here's your expense summary for ${reportData.period || 'this period'}:</p>
          
          <div class="stats">
            <div class="stat-item">
              <strong>💰 Total Spent:</strong> $${reportData.total?.toFixed(2) || '0.00'}
            </div>
            <div class="stat-item">
              <strong>📝 Total Expenses:</strong> ${reportData.count || 0}
            </div>
            <div class="stat-item">
              <strong>📅 Period:</strong> ${reportData.period || 'All time'}
            </div>
          </div>

          <p style="margin-top: 30px;">
            <a href="${process.env.CLIENT_URL}/dashboard/reports" style="color: #667eea;">View Detailed Report</a>
          </p>

          <p style="margin-top: 30px;">Best regards,<br><strong>Expense Management Team</strong></p>
        </div>
        <div class="footer">
          <p>&copy; ${new Date().getFullYear()} Expense Management System. All rights reserved.</p>
        </div>
      </div>
    </body>
    </html>
  `;

  return await sendEmail({ to, subject, html });
};

// Verify configuration on startup
verifyEmailConfig();

module.exports = {
  sendEmail,
  sendOTPEmail,
  sendWelcomeEmail,
  sendPasswordResetEmail,
  sendExpenseReportEmail,
  verifyEmailConfig
};