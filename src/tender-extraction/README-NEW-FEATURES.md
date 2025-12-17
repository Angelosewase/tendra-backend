# Tender Extraction - agent actions documentation

## Overview

This document describes the two new functionalities added to the Tender Extraction module:
1. **Find Insights** - Quick analysis for decision-making (returns md)
2. **Analyze Document** - Comprehensive document analysis (returns md)

**Note:** Both features return md responses instead of structured JSON objects, providing natural language analysis that is easy to read and understand.

---

## 1. Find Insights

### Purpose
Quick analysis to help users make go/no-go decisions about tender opportunities. Extracts key insights, deadlines, risks, and opportunities. Returns a md analysis for easy reading.

### Endpoints

#### 1.1 Find Insights (Text or File ID)

**Endpoint:** `POST /tender-extraction/find-insights`

**Description:** Analyze a tender document using either text content or a reference to an already uploaded file.

**Authentication:** Required (JWT Bearer Token)

**Request Body:**
```json
{
  "text": "Optional: Tender document text content",
  "fileId": "Optional: ID of an already uploaded file",
  "focusAreas": ["budget", "timeline", "requirements", "risks"]
}
```

**Note:** You must provide either `text` OR `fileId`, but not both.

**Example Request with Text:**
```bash
curl -X POST http://localhost:3030/api/tender-extraction/find-insights \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "text": "TENDER NOTICE\n\nProcuring Entity: Ministry of Public Works...",
    "focusAreas": ["budget", "timeline"]
  }'
```

**Example Request with File ID:**
```bash
curl -X POST http://localhost:3030/api/tender-extraction/find-insights \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "fileId": "507f1f77bcf86cd799439011",
    "focusAreas": ["requirements", "eligibility"]
  }'
```

**Response:**
Returns a md analysis containing:
- Executive summary
- Key insights (categorized by type: budget, timeline, technical, legal, eligibility, etc.)
- Key deadlines with days remaining
- Risk factors with severity ratings
- Opportunities with impact assessments

**Example Response:**
```
EXECUTIVE SUMMARY:
This tender is for a construction project worth approximately $5M with a 6-month timeline. The procuring entity requires bidders to have minimum 5 years of experience in road construction and ISO 9001 certification.

KEY INSIGHTS:

1. Budget (High Importance)
   - Estimated contract value: $5,000,000 USD
   - Bid security required: $50,000 (1% of contract value)
   - Action required: Ensure financial capacity documentation is ready

2. Timeline (Critical Importance)
   - Submission deadline: February 15, 2024 (15 days remaining)
   - Project duration: 6 months from contract award
   - Action required: Prepare and submit bid documents before deadline

3. Technical Requirements (High Importance)
   - Minimum 5 years experience in road construction
   - ISO 9001 quality management certification required
   - Related section: Technical Specifications

KEY DEADLINES:
- Submission Deadline: February 15, 2024 (15 days remaining)
- Pre-bid Meeting: February 1, 2024 (1 day remaining)
- Tender Opening: February 16, 2024 (16 days remaining)

RISK FACTORS:
- High Severity: Tight timeline for bid preparation (15 days remaining)
  Mitigation: Consider resource allocation and prioritize critical documentation

- Medium Severity: Performance bond requirement of 10% contract value
  Mitigation: Ensure bonding capacity is available

OPPORTUNITIES:
- High Impact: Long-term maintenance contract opportunity mentioned in scope
- Medium Impact: Potential for additional work orders during project execution
```

#### 1.2 Find Insights from File Upload

**Endpoint:** `POST /tender-extraction/find-insights-from-file`

**Description:** Upload a file directly and get insights (alternative to using fileId).

**Authentication:** Required (JWT Bearer Token)

**Content-Type:** `multipart/form-data`

**Form Data:**
- `file` (required): PDF or text file
- `focusAreas` (optional): Array of focus areas as JSON string

**Example Request:**
```bash
curl -X POST http://localhost:3030/api/tender-extraction/find-insights-from-file \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -F "file=@tender-document.pdf" \
  -F 'focusAreas=["budget", "timeline"]'
```

**JavaScript Example:**
```javascript
const formData = new FormData();
formData.append('file', fileInput.files[0]);
formData.append('focusAreas', JSON.stringify(['budget', 'timeline']));

const response = await fetch('/api/tender-extraction/find-insights-from-file', {
  method: 'POST',
  headers: {
    'Authorization': `Bearer ${token}`
  },
  body: formData
});

const analysisText = await response.text();
console.log(analysisText); // md analysis result
```

---

## 2. Analyze Document

### Purpose
Comprehensive document analysis for detailed understanding when preparing a bid. Supports multiple analysis types and custom questions. Returns a md analysis with structured sections for easy reading.

### Analysis Types

- **comprehensive** - Full analysis covering all aspects
- **quick** - Essential information only (faster)
- **eligibility** - Focus on eligibility criteria and requirements
- **technical** - Focus on technical specifications
- **financial** - Focus on budget, bonds, and payment terms
- **compliance** - Focus on compliance and submission requirements

### Endpoints

#### 2.1 Analyze Document (Text or File ID)

**Endpoint:** `POST /tender-extraction/analyze-document`

**Description:** Perform comprehensive or focused analysis using text content or a file reference.

**Authentication:** Required (JWT Bearer Token)

**Request Body:**
```json
{
  "text": "Optional: Tender document text content",
  "fileId": "Optional: ID of an already uploaded file",
  "analysisType": "comprehensive",
  "customQuestions": [
    "What certifications are required?",
    "What is the payment schedule?"
  ]
}
```

**Example Request - Comprehensive Analysis:**
```bash
curl -X POST http://localhost:3030/api/tender-extraction/analyze-document \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "fileId": "507f1f77bcf86cd799439011",
    "analysisType": "comprehensive"
  }'
```

**Example Request - Eligibility Check with Custom Questions:**
```bash
curl -X POST http://localhost:3030/api/tender-extraction/analyze-document \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "fileId": "507f1f77bcf86cd799439011",
    "analysisType": "eligibility",
    "customQuestions": [
      "What are the minimum years of experience required?",
      "What financial documents must be submitted?"
    ]
  }'
```

**Response:**
Returns a md comprehensive analysis. The content structure varies by analysis type:

- **Comprehensive**: Full analysis covering document identification, sections, timeline, eligibility, technical requirements, financial analysis, compliance, evaluation, recommendations, and warnings
- **Quick**: Essential information only (document identification, key sections, critical timeline, important recommendations, critical warnings)
- **Eligibility**: Focus on eligibility criteria, required documentation, preparation recommendations, and common pitfalls
- **Technical**: Technical requirements categorized by priority, qualifications needed, proposal recommendations, and compliance warnings
- **Financial**: Budget analysis, bid security, performance bonds, payment terms, financial qualifications, and risk assessment
- **Compliance**: Compliance requirements, submission guidelines, certifications, penalties, and non-compliance risks

If custom questions are provided, detailed answers with confidence levels are included.

**Example Response (Comprehensive Analysis):**
```
DOCUMENT IDENTIFICATION
Document Type: Tender Notice
Document Title: Construction of Highway Section A-B
Issuing Authority: Ministry of Public Works

KEY SECTIONS

1. Scope of Work (High Relevance)
   Content: Construction of 10km highway section with asphalt paving and drainage systems
   Key Points:
   - 10km highway construction
   - Asphalt paving required
   - Drainage systems installation
   - Road markings and signage

2. Technical Specifications (High Relevance)
   Content: Detailed technical requirements for materials, methods, and standards
   Key Points:
   - Material specifications
   - Construction methods
   - Quality standards

TIMELINE
Issue Date: January 15, 2024
Submission Deadline: February 15, 2024
Opening Date: February 16, 2024
Validity Period: 90 days from submission
Project Duration: 6 months from contract award

ELIGIBILITY CHECKLIST
1. Minimum 5 years experience in road construction (Mandatory)
   Description: Company must have 5+ years in road construction
   Documentation Required:
   - Company registration certificate
   - Project portfolio demonstrating experience
   - References from previous projects

2. ISO 9001 Certification (Mandatory)
   Description: Valid quality management certification required
   Documentation Required:
   - Current ISO 9001 certificate
   - Certificate validity proof

TECHNICAL REQUIREMENTS
1. ISO 9001 Certification (Must-Have)
   Category: Quality Management
   Specifications: Valid certification required at bid submission

2. Minimum Equipment Requirements (Must-Have)
   Category: Equipment
   Specifications: Asphalt paver, road roller, and related construction equipment

FINANCIAL ANALYSIS
Estimated Contract Value: $5,000,000 USD
Bid Security:
  - Required: Yes
  - Amount: $50,000 USD
  - Validity Period: 120 days
Performance Bond:
  - Required: Yes
  - Percentage: 10% of contract value
  - Details: To be provided within 14 days of contract award
Payment Terms:
  - 30% advance payment upon contract signing
  - 60% progress payments based on milestones
  - 10% retention amount released upon completion

RECOMMENDATIONS
1. Eligibility (High Priority)
   Recommendation: Ensure all required certifications are current and valid at the time of bid submission. Prepare comprehensive documentation package demonstrating experience.

2. Technical Proposal (High Priority)
   Recommendation: Highlight relevant past projects in technical proposal. Emphasize quality management systems and equipment capabilities.

WARNINGS
1. Deadline Warning
   Type: Deadline
   Message: Submission deadline is in 15 days. Ensure all documentation is prepared and submitted on time to avoid disqualification.
   Severity: Warning

CUSTOM ANSWERS
1. Question: What certifications are required?
   Answer: ISO 9001 quality management certification and ISO 14001 environmental management certification are required. Both must be valid at the time of bid submission.
   Confidence: High
   Source Section: Requirements Section

2. Question: What is the payment schedule?
   Answer: The payment schedule includes 30% advance payment upon contract signing, 60% progress payments based on milestone completion, and 10% retention amount released upon project completion and acceptance.
   Confidence: High
   Source Section: Payment Terms Section
```

#### 2.2 Analyze Document from File Upload

**Endpoint:** `POST /tender-extraction/analyze-document-from-file`

**Description:** Upload a file directly and perform analysis (alternative to using fileId).

**Authentication:** Required (JWT Bearer Token)

**Content-Type:** `multipart/form-data`

**Form Data:**
- `file` (required): PDF or text file
- `analysisType` (optional): One of: comprehensive, quick, eligibility, technical, financial, compliance (default: comprehensive)
- `customQuestions` (optional): Array of custom questions as JSON string

**Example Request:**
```bash
curl -X POST http://localhost:3030/api/tender-extraction/analyze-document-from-file \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -F "file=@tender-document.pdf" \
  -F "analysisType=eligibility" \
  -F 'customQuestions=["What certifications are needed?"]'
```

**JavaScript Example:**
```javascript
const formData = new FormData();
formData.append('file', fileInput.files[0]);
formData.append('analysisType', 'financial');
formData.append('customQuestions', JSON.stringify([
  'What is the payment schedule?',
  'Are performance bonds required?'
]));

const response = await fetch('/api/tender-extraction/analyze-document-from-file', {
  method: 'POST',
  headers: {
    'Authorization': `Bearer ${token}`
  },
  body: formData
});

const analysisText = await response.text();
console.log(analysisText); // md analysis result
```

---


