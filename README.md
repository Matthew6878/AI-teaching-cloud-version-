# AI Professor - AI Lecturer & Academic Suite

AI Professor is an intelligent, AI-powered educational platform designed to act as a world-class lecturer, tutor, and administrative assistant. Built with React and the Google Gemini API, it provides a suite of tools for learning, content creation, and academic management.

## 🌟 Features

### 🎓 Lecture Hall (Chat Interface)
The core conversational interface where users can interact with AI Professor.
- **Deep Explanations:** Explains complex concepts with clarity, structure, and analogies.
- **Markdown Support:** Renders code blocks, tables, and formatted text beautifully.
- **Contextual Awareness:** Remembers conversation history within sessions.

### 📝 Exam Center
Generate mock exams based on your own study materials.
- **Context Grounding:** Select specific folders from the Resource Hub to act as the source material.
- **Automated Generation:** Creates multiple-choice and essay questions with answer keys.
- **Split View:** View the generated exam alongside configuration options.

### 🎥 Concept Visualizer
A multi-modal learning tool that combines text and video.
- **Expert Explanation:** Generates a textual breakdown of any query.
- **AI Video Generation:** Uses the **Google Veo** model to generate silent, cinematic videos that visually demonstrate the concept.

### 🗂️ Resource Hub
A client-side file management system.
- **File Management:** Upload PDFs, text files, and images.
- **Organization:** Create folders to organize course materials.
- **Integration:** Resources uploaded here are used by the Exam Center for context.

### ⚙️ Admin Hub
A dedicated mode for administrative tasks.
- **Task Assistance:** Drafts professional emails, formats data, and creates schedules.
- **Persona Switch:** Changes the AI's system instruction to be efficient and precise rather than educational.

### 🎨 UI/UX
- **Theme Support:** Fully functional Light and Dark modes.
- **Responsive Design:** Optimized for PC, Tablets, and Mobile phones. Views like Exam Center and Resource Hub automatically adapt from split-screen to stacked layouts on smaller devices.
- **Local Storage:** Chats and resources are saved locally using IndexedDB.

---

## 🛠️ Tech Stack

- **Frontend:** React 19, TypeScript
- **Styling:** Tailwind CSS, Lucide React (Icons)
- **AI Integration:** Google GenAI SDK (`@google/genai`)
- **Models Used:** 
  - `gemini-3-flash-preview` (Text & Reasoning)
  - `veo-3.1-fast-generate-preview` (Video Generation)
- **Storage:** IndexedDB (Client-side persistence)

---

## 🚀 Getting Started

### Prerequisites
- Node.js (v18 or higher)
- A Google Cloud Project with the **Gemini API** enabled.
- For Video Generation, you need a paid/billed project to access the Veo model.

### Installation

1. **Clone the repository:**
   ```bash
   git clone https://github.com/your-username/ai-professor.git
   cd ai-professor
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Set up Environment Variables:**
   Create a `.env` file in the root directory and add your API key:
   ```env
   API_KEY=your_google_genai_api_key_here
   ```

4. **Run the development server:**
   ```bash
   npm start
   # or
   npm run dev
   ```

---

## 📖 Usage Guide

### 1. Generating an Exam
1. Go to **Resources**.
2. Create a folder (e.g., "Physics 101").
3. Upload relevant text files or notes into that folder.
4. Go to **Exam Center**.
5. Select "Physics 101" from the dropdown.
6. Click "Generate Exam".

### 2. Using the Visualizer
1. Go to **Visualizer**.
2. Type a concept (e.g., "Black Hole Event Horizon").
3. Click "Explain & Visualize".
4. *Note: You may be prompted to select a Google Cloud Project API key if the default key does not have Veo access permissions.*

### 3. Switching Themes
Click the ☀️/🌙 icon at the bottom of the sidebar to toggle between Light and Dark modes.

---

## 📂 Project Structure

```text
src/
├── components/       # Reusable UI components (Sidebar, ChatInput, etc.)
├── services/         # API and Storage logic
│   ├── geminiService.ts  # Interaction with Google GenAI SDK
│   └── storageService.ts # IndexedDB wrapper
├── utils/            # Helper functions (Markdown rendering)
├── App.tsx           # Main application layout and routing
├── constants.ts      # System instructions and model names
├── types.ts          # TypeScript interfaces
└── index.tsx         # Entry point
```

---

## ⚠️ Important Notes

- **Data Persistence:** This app uses the browser's IndexedDB. If you clear your browser cache/data, your chat history and uploaded resources will be lost.
- **API Costs:** Using the Gemini API and Veo model may incur costs depending on your Google Cloud billing plan.

## 📄 License

[MIT](LICENSE)