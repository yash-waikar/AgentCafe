# Agent Café ☕

A real-time multi-agent AI visualization dashboard built with Next.js 15, featuring authentication, interactive visualizations, and comprehensive agent monitoring.

![Agent Café](https://img.shields.io/badge/Next.js-15.5.5-black?style=for-the-badge&logo=next.js)
![TypeScript](https://img.shields.io/badge/TypeScript-5.0-blue?style=for-the-badge&logo=typescript)
![Tailwind CSS](https://img.shields.io/badge/Tailwind-4.0-38bdf8?style=for-the-badge&logo=tailwindcss)
![NextAuth.js](https://img.shields.io/badge/NextAuth.js-Authentication-green?style=for-the-badge)

## ✨ Features

- 🔐 **Authentication System** - Secure login with NextAuth.js
- 🤖 **Agent Network Visualization** - Interactive D3.js-powered agent graphs
- 📊 **Real-time Metrics Dashboard** - Live performance monitoring
- 🔌 **MCP Hub Management** - Model Context Protocol agent management
- ⚡ **Real-time Updates** - Live data simulation and updates
- 📱 **Responsive Design** - Mobile-friendly interface
- 🎨 **Modern UI** - Clean design with Tailwind CSS
- 📈 **Timeline Activity** - Agent activity tracking and visualization

## 🚀 Quick Start

### Prerequisites

- Node.js 18+ 
- npm or yarn

### Installation

1. **Clone the repository**
   ```bash
   git clone https://github.com/yourusername/agent-cafe.git
   cd agent-cafe
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Set up environment variables**
   ```bash
   cp .env.example .env.local
   ```
   
   Edit `.env.local` with your configuration:
   ```env
   NEXTAUTH_SECRET=your-secret-key-change-this-in-production
   NEXTAUTH_URL=http://localhost:3000
   ```

4. **Run the development server**
   ```bash
   npm run dev
   ```

5. **Open your browser**
   Navigate to [http://localhost:3000](http://localhost:3000)

## 🔑 Demo Credentials

For quick testing, use these demo credentials:

- **Username:** `demo` **Password:** `demo`
- **Username:** `admin` **Password:** `admin`

## 🏗️ Project Structure

```
agent-cafe/
├── app/                    # Next.js 15 App Router
│   ├── api/auth/          # NextAuth.js API routes
│   ├── auth/signin/       # Custom sign-in page
│   ├── mcp/               # MCP Hub page
│   ├── metrics/           # Metrics dashboard
│   └── profile/           # User profile page
├── components/            # Reusable React components
│   ├── Dashboard/         # Dashboard components
│   ├── Graph/             # D3.js visualizations
│   ├── MCP/               # MCP-related components
│   ├── Metrics/           # Metrics components
│   ├── Navigation/        # Navigation components
│   └── Timeline/          # Timeline components
├── hooks/                 # Custom React hooks
├── lib/                   # Utility functions and mock data
├── providers/             # React context providers
└── types/                 # TypeScript type definitions
```

## 🛠️ Technology Stack

- **Framework:** Next.js 15 with App Router
- **Language:** TypeScript
- **Styling:** Tailwind CSS 4.0
- **Authentication:** NextAuth.js
- **Visualization:** D3.js
- **Icons:** Lucide React
- **Development:** Turbopack

## 📊 Features Overview

### Agent Network Visualization
- Interactive force-directed graph
- Real-time agent status updates
- Drag and drop interactions
- Dynamic connections between agents

### Metrics Dashboard
- Live performance metrics
- Throughput gauges
- Latency charts
- Error rate monitoring

### MCP Hub
- Model Context Protocol agent management
- Connection status monitoring
- Agent configuration
- Real-time health checks

### Authentication
- Secure login/logout
- Session management
- Route protection
- User profiles

## 🔧 Development

### Available Scripts

```bash
npm run dev          # Start development server with Turbopack
npm run build        # Build for production
npm run start        # Start production server
npm run lint         # Run ESLint
```

### Environment Variables

| Variable | Description | Required |
|----------|-------------|----------|
| `NEXTAUTH_SECRET` | Secret for NextAuth.js | Yes |
| `NEXTAUTH_URL` | Base URL for authentication | Yes |
| `GITHUB_ID` | GitHub OAuth App ID | No |
| `GITHUB_SECRET` | GitHub OAuth App Secret | No |
| `GOOGLE_CLIENT_ID` | Google OAuth Client ID | No |
| `GOOGLE_CLIENT_SECRET` | Google OAuth Client Secret | No |

## 🚀 Deployment

### Vercel (Recommended)

1. Push your code to GitHub
2. Connect your repository to Vercel
3. Set environment variables in Vercel dashboard
4. Deploy automatically on every push

### Other Platforms

This is a standard Next.js application and can be deployed to any platform that supports Node.js.

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/amazing-feature`
3. Commit your changes: `git commit -m 'Add amazing feature'`
4. Push to the branch: `git push origin feature/amazing-feature`
5. Open a Pull Request

## 📝 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🙏 Acknowledgments

- Next.js team for the amazing framework
- NextAuth.js for authentication
- D3.js for visualizations
- Tailwind CSS for styling
- Lucide for beautiful icons

---

Built with ❤️ by [Your Name](https://github.com/yourusername)
