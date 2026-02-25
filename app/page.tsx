'use client'

import React, { useState, useEffect, useRef, useCallback } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import { copyToClipboard } from '@/lib/clipboard'
import { crawlWebsite } from '@/lib/ragKnowledgeBase'
import { cn, generateUUID } from '@/lib/utils'
import { KnowledgeBaseUpload } from '@/components/KnowledgeBaseUpload'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Label } from '@/components/ui/label'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import {
  LayoutDashboard, Calendar, Users, Settings, FileText, Play,
  AlertTriangle, CheckCircle, Clock, Send, Mic, Camera, Eye,
  Shield, ShieldAlert, ShieldCheck, ChevronRight,
  Plus, X, Search, BarChart3, TrendingUp, Star, Award,
  Loader2, Download, Copy, Menu, ArrowLeft, Video,
  Monitor, Brain, UserCheck, AlertCircle, Info, Volume2, Radio,
  ChevronLeft
} from 'lucide-react'

// ─── Constants ────────────────────────────────────────────────────────────────

const CONDUCTOR_AGENT_ID = '699ebbe5dface63cd8b1d6b7'
const EVALUATOR_AGENT_ID = '699ebbe6346f4f61f76afc46'
const RAG_ID = '699ebbbcb45a5c2df190a350'

const THEME_VARS: React.CSSProperties = {
  '--background': '20 30% 4%',
  '--foreground': '35 20% 90%',
  '--card': '20 25% 7%',
  '--card-foreground': '35 20% 90%',
  '--popover': '20 25% 10%',
  '--popover-foreground': '35 20% 90%',
  '--primary': '35 20% 90%',
  '--primary-foreground': '20 30% 8%',
  '--secondary': '20 20% 12%',
  '--secondary-foreground': '35 20% 90%',
  '--accent': '36 60% 31%',
  '--accent-foreground': '35 20% 95%',
  '--destructive': '0 63% 31%',
  '--destructive-foreground': '0 0% 98%',
  '--muted': '20 18% 15%',
  '--muted-foreground': '35 15% 55%',
  '--border': '20 18% 16%',
  '--input': '20 20% 20%',
  '--ring': '36 60% 31%',
  '--radius': '0.5rem',
  '--chart-1': '27 61% 35%',
  '--chart-2': '36 60% 31%',
  '--chart-3': '30 50% 40%',
  '--chart-4': '20 45% 45%',
  '--chart-5': '15 55% 38%',
  '--sidebar-background': '20 28% 6%',
  '--sidebar-foreground': '35 20% 90%',
  '--sidebar-border': '20 18% 12%',
  '--sidebar-primary': '36 60% 31%',
  '--sidebar-primary-foreground': '35 20% 95%',
  '--sidebar-accent': '20 18% 12%',
  '--sidebar-accent-foreground': '35 20% 90%',
} as React.CSSProperties

// ─── Type Definitions ─────────────────────────────────────────────────────────

interface CheatingSettings {
  faceDetectionSensitivity: number
  eyeTrackingThreshold: number
  noiseTolerance: number
}

interface IntegrityEvent {
  id: string
  timestamp: string
  type: 'face_detection' | 'eye_tracking' | 'lip_sync' | 'background_noise' | 'tab_switch' | 'copy_paste'
  severity: 'low' | 'medium' | 'high'
  description: string
}

interface TranscriptEntry {
  id: string
  timestamp: string
  speaker: 'agent' | 'candidate'
  message: string
}

interface EvaluationReport {
  candidateSummary: string
  overallScore: number
  competencyScores: { competency: string; score: number; feedback: string }[]
  integrityAssessment: { integrityScore: number; violationsSummary: string; severityLevel: string }
  strengths: string[]
  concerns: string[]
  recommendation: string
  recommendationRationale: string
  detailedFeedback: string
}

interface InterviewSession {
  id: string
  candidateName: string
  candidateEmail: string
  jobRole: string
  status: 'pending' | 'active' | 'completed' | 'flagged'
  createdAt: string
  questions: string[]
  timeLimit: number
  numberOfQuestions: number
  integrityScore: number
  integrityEvents: IntegrityEvent[]
  transcript: TranscriptEntry[]
  evaluationReport?: EvaluationReport
  cheatingSettings: CheatingSettings
}

type ScreenName = 'dashboard' | 'create-session' | 'interview' | 'session-review' | 'evaluation-report' | 'settings' | 'candidates'

// ─── Helpers ──────────────────────────────────────────────────────────────────

function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-2">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### '))
          return <h4 key={i} className="font-semibold text-sm mt-3 mb-1">{line.slice(4)}</h4>
        if (line.startsWith('## '))
          return <h3 key={i} className="font-semibold text-base mt-3 mb-1">{line.slice(3)}</h3>
        if (line.startsWith('# '))
          return <h2 key={i} className="font-bold text-lg mt-4 mb-2">{line.slice(2)}</h2>
        if (line.startsWith('- ') || line.startsWith('* '))
          return <li key={i} className="ml-4 list-disc text-sm">{formatInline(line.slice(2))}</li>
        if (/^\d+\.\s/.test(line))
          return <li key={i} className="ml-4 list-decimal text-sm">{formatInline(line.replace(/^\d+\.\s/, ''))}</li>
        if (!line.trim()) return <div key={i} className="h-1" />
        return <p key={i} className="text-sm">{formatInline(line)}</p>
      })}
    </div>
  )
}

function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? <strong key={i} className="font-semibold">{part}</strong> : part
  )
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`
}

function getStatusColor(status: string): string {
  switch (status) {
    case 'pending': return 'bg-muted text-muted-foreground'
    case 'active': return 'bg-blue-900/50 text-blue-300'
    case 'completed': return 'bg-green-900/50 text-green-300'
    case 'flagged': return 'bg-red-900/50 text-red-300'
    default: return 'bg-muted text-muted-foreground'
  }
}

function getSeverityColor(severity: string): string {
  switch (severity) {
    case 'low': return 'bg-yellow-900/40 text-yellow-300'
    case 'medium': return 'bg-orange-900/40 text-orange-300'
    case 'high': return 'bg-red-900/40 text-red-300'
    default: return 'bg-muted text-muted-foreground'
  }
}

function getIntegrityColor(score: number): string {
  if (score >= 80) return 'text-green-400'
  if (score >= 50) return 'text-yellow-400'
  return 'text-red-400'
}

function getIntegrityBg(score: number): string {
  if (score >= 80) return 'bg-green-500'
  if (score >= 50) return 'bg-yellow-500'
  return 'bg-red-500'
}

const JOB_ROLES = [
  'Frontend Developer', 'Backend Developer', 'Product Manager',
  'Data Engineer', 'UX Designer', 'DevOps Engineer'
]

const INTEGRITY_EVENT_TYPES: { type: IntegrityEvent['type']; description: string; severity: IntegrityEvent['severity'] }[] = [
  { type: 'face_detection', description: 'Second face detected in frame', severity: 'high' },
  { type: 'eye_tracking', description: 'Eyes off screen for extended period', severity: 'medium' },
  { type: 'tab_switch', description: 'Tab switch detected', severity: 'high' },
  { type: 'background_noise', description: 'Background noise spike detected', severity: 'low' },
  { type: 'copy_paste', description: 'Copy/paste action detected', severity: 'medium' },
  { type: 'lip_sync', description: 'Lip sync anomaly detected', severity: 'medium' },
]

// ─── Initial Mock Data ────────────────────────────────────────────────────────

function createMockSessions(): InterviewSession[] {
  return [
    {
      id: generateUUID(),
      candidateName: 'Sarah Chen',
      candidateEmail: 'sarah.chen@email.com',
      jobRole: 'Frontend Developer',
      status: 'completed',
      createdAt: '2026-02-23T10:00:00Z',
      questions: ['Tell me about your experience with React.', 'How do you handle state management?'],
      timeLimit: 45,
      numberOfQuestions: 5,
      integrityScore: 87,
      integrityEvents: [
        { id: generateUUID(), timestamp: '2026-02-23T10:15:00Z', type: 'eye_tracking', severity: 'low', description: 'Brief glance away from screen' },
        { id: generateUUID(), timestamp: '2026-02-23T10:32:00Z', type: 'background_noise', severity: 'low', description: 'Minor background noise detected' },
      ],
      transcript: [
        { id: generateUUID(), timestamp: '10:00', speaker: 'agent', message: 'Welcome to the interview. Let us begin with your experience in frontend development.' },
        { id: generateUUID(), timestamp: '10:01', speaker: 'candidate', message: 'Thank you! I have 5 years of experience building React applications with TypeScript.' },
        { id: generateUUID(), timestamp: '10:03', speaker: 'agent', message: 'Can you describe a challenging project where you used React?' },
        { id: generateUUID(), timestamp: '10:05', speaker: 'candidate', message: 'I built a real-time dashboard for monitoring IoT devices. It handled thousands of data points using WebSocket connections and optimized rendering with virtualization.' },
      ],
      cheatingSettings: { faceDetectionSensitivity: 70, eyeTrackingThreshold: 60, noiseTolerance: 50 },
    },
    {
      id: generateUUID(),
      candidateName: 'Michael Torres',
      candidateEmail: 'michael.t@email.com',
      jobRole: 'Product Manager',
      status: 'active',
      createdAt: '2026-02-24T14:00:00Z',
      questions: ['Describe your product management methodology.'],
      timeLimit: 60,
      numberOfQuestions: 6,
      integrityScore: 92,
      integrityEvents: [],
      transcript: [
        { id: generateUUID(), timestamp: '14:00', speaker: 'agent', message: 'Hello Michael, welcome to the interview. Let us discuss your PM experience.' },
        { id: generateUUID(), timestamp: '14:01', speaker: 'candidate', message: 'I follow an outcome-driven approach, focusing on measurable user impact.' },
      ],
      cheatingSettings: { faceDetectionSensitivity: 70, eyeTrackingThreshold: 60, noiseTolerance: 50 },
    },
    {
      id: generateUUID(),
      candidateName: 'Alex Johnson',
      candidateEmail: 'alex.j@email.com',
      jobRole: 'Data Engineer',
      status: 'flagged',
      createdAt: '2026-02-22T09:00:00Z',
      questions: ['What is your experience with ETL pipelines?'],
      timeLimit: 45,
      numberOfQuestions: 5,
      integrityScore: 54,
      integrityEvents: [
        { id: generateUUID(), timestamp: '2026-02-22T09:10:00Z', type: 'tab_switch', severity: 'high', description: 'Tab switch detected - candidate switched to another browser tab' },
        { id: generateUUID(), timestamp: '2026-02-22T09:18:00Z', type: 'face_detection', severity: 'high', description: 'Second face detected in camera frame' },
        { id: generateUUID(), timestamp: '2026-02-22T09:25:00Z', type: 'copy_paste', severity: 'medium', description: 'Copy/paste action detected in answer input' },
        { id: generateUUID(), timestamp: '2026-02-22T09:30:00Z', type: 'eye_tracking', severity: 'medium', description: 'Eyes off screen for 8 seconds' },
      ],
      transcript: [
        { id: generateUUID(), timestamp: '09:00', speaker: 'agent', message: 'Welcome Alex. Let us start with your data engineering background.' },
        { id: generateUUID(), timestamp: '09:02', speaker: 'candidate', message: 'I have worked with Apache Spark and Airflow for building data pipelines.' },
      ],
      cheatingSettings: { faceDetectionSensitivity: 80, eyeTrackingThreshold: 70, noiseTolerance: 40 },
    },
    {
      id: generateUUID(),
      candidateName: 'Emily Williams',
      candidateEmail: 'emily.w@email.com',
      jobRole: 'UX Designer',
      status: 'pending',
      createdAt: '2026-02-25T08:00:00Z',
      questions: [],
      timeLimit: 45,
      numberOfQuestions: 5,
      integrityScore: 0,
      integrityEvents: [],
      transcript: [],
      cheatingSettings: { faceDetectionSensitivity: 70, eyeTrackingThreshold: 60, noiseTolerance: 50 },
    },
  ]
}

// ─── Sample Evaluation Data ───────────────────────────────────────────────────

const SAMPLE_EVALUATION: EvaluationReport = {
  candidateSummary: 'Sarah Chen demonstrated strong technical skills in frontend development with particular expertise in React, TypeScript, and performance optimization. She communicated clearly and provided detailed examples from her professional experience.',
  overallScore: 8.2,
  competencyScores: [
    { competency: 'Technical Knowledge', score: 9, feedback: 'Excellent understanding of React ecosystem, state management patterns, and performance optimization techniques.' },
    { competency: 'Problem Solving', score: 8, feedback: 'Strong analytical approach. Provided clear step-by-step solutions to complex scenarios.' },
    { competency: 'Communication', score: 8, feedback: 'Articulate and well-structured responses. Good use of technical terminology.' },
    { competency: 'System Design', score: 7, feedback: 'Good understanding of architecture patterns. Could improve on scalability considerations.' },
  ],
  integrityAssessment: { integrityScore: 87, violationsSummary: 'Minor eye tracking anomalies detected. No significant integrity concerns.', severityLevel: 'low' },
  strengths: [
    'Deep React and TypeScript expertise',
    'Strong problem-solving methodology',
    'Excellent communication skills',
    'Solid understanding of web performance',
  ],
  concerns: [
    'Limited experience with backend systems',
    'Could improve system design thinking for scale',
  ],
  recommendation: 'hire',
  recommendationRationale: 'Sarah demonstrates the technical depth and communication skills needed for the Senior Frontend Developer role. Her experience with complex React applications aligns well with team needs.',
  detailedFeedback: 'Sarah Chen presented herself as a strong candidate for the Senior Frontend Developer position. Her technical answers showed depth of understanding in React, modern JavaScript, and web performance optimization.\n\nShe provided concrete examples from her work experience, including a real-time IoT dashboard project that demonstrated her ability to handle complex state management and rendering optimization.\n\nAreas for growth include broader system design thinking and backend integration patterns, which can be developed on the job with mentorship.',
}

// ─── ErrorBoundary ────────────────────────────────────────────────────────────

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, error: '' }
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error: error.message }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
          <div className="text-center p-8 max-w-md">
            <h2 className="text-xl font-semibold mb-2">Something went wrong</h2>
            <p className="text-muted-foreground mb-4 text-sm">{this.state.error}</p>
            <button onClick={() => this.setState({ hasError: false, error: '' })} className="px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm">
              Try again
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

// ─── Inline Alert Component ───────────────────────────────────────────────────

function InlineAlert({ message, type, onDismiss }: { message: string; type: 'info' | 'warning' | 'error' | 'success'; onDismiss?: () => void }) {
  const bgMap: Record<string, string> = { info: 'bg-blue-900/40 border-blue-700', warning: 'bg-yellow-900/40 border-yellow-700', error: 'bg-red-900/40 border-red-700', success: 'bg-green-900/40 border-green-700' }
  const textMap: Record<string, string> = { info: 'text-blue-300', warning: 'text-yellow-300', error: 'text-red-300', success: 'text-green-300' }
  return (
    <div className={cn('flex items-center justify-between gap-2 px-4 py-3 rounded-lg border text-sm', bgMap[type], textMap[type])}>
      <div className="flex items-center gap-2">
        {type === 'warning' && <AlertTriangle className="h-4 w-4 shrink-0" />}
        {type === 'error' && <AlertCircle className="h-4 w-4 shrink-0" />}
        {type === 'info' && <Info className="h-4 w-4 shrink-0" />}
        {type === 'success' && <CheckCircle className="h-4 w-4 shrink-0" />}
        <span>{message}</span>
      </div>
      {onDismiss && <button onClick={onDismiss} className="shrink-0"><X className="h-4 w-4" /></button>}
    </div>
  )
}

// ─── Integrity Score Circle ───────────────────────────────────────────────────

function IntegrityScoreCircle({ score, size = 120 }: { score: number; size?: number }) {
  const radius = (size - 12) / 2
  const circumference = 2 * Math.PI * radius
  const progress = (score / 100) * circumference
  const colorClass = getIntegrityColor(score)
  const strokeColor = score >= 80 ? '#22c55e' : score >= 50 ? '#eab308' : '#ef4444'

  return (
    <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="hsl(20 18% 15%)" strokeWidth="8" />
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke={strokeColor} strokeWidth="8" strokeDasharray={circumference} strokeDashoffset={circumference - progress} strokeLinecap="round" className="transition-all duration-1000" />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className={cn('text-2xl font-bold', colorClass)}>{score}</span>
        <span className="text-xs text-muted-foreground">/ 100</span>
      </div>
    </div>
  )
}

// ─── Stat Card ────────────────────────────────────────────────────────────────

function StatCard({ title, value, icon: Icon, accent }: { title: string; value: number | string; icon: React.ElementType; accent?: string }) {
  return (
    <Card className="bg-card border-border shadow-lg">
      <CardContent className="p-5">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-muted-foreground font-sans">{title}</p>
            <p className="text-2xl font-bold font-serif mt-1">{value}</p>
          </div>
          <div className={cn('p-3 rounded-lg', accent || 'bg-secondary')}>
            <Icon className="h-5 w-5" />
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

// ─── Session Card ─────────────────────────────────────────────────────────────

function SessionCard({ session, onClick }: { session: InterviewSession; onClick: () => void }) {
  const dateStr = new Date(session.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
  return (
    <Card className="bg-card border-border shadow-lg hover:shadow-xl transition-all duration-300 cursor-pointer group" onClick={onClick}>
      <CardContent className="p-5">
        <div className="flex items-start justify-between mb-3">
          <div>
            <h3 className="font-serif font-semibold text-base transition-colors">{session.candidateName}</h3>
            <p className="text-sm text-muted-foreground">{session.jobRole}</p>
          </div>
          <Badge className={cn('text-xs', getStatusColor(session.status))}>{session.status}</Badge>
        </div>
        <p className="text-xs text-muted-foreground mb-3">{dateStr}</p>
        {session.status !== 'pending' ? (
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-muted-foreground">Integrity</span>
              <span className={getIntegrityColor(session.integrityScore)}>{session.integrityScore}%</span>
            </div>
            <div className="w-full h-1.5 bg-secondary rounded-full overflow-hidden">
              <div className={cn('h-full rounded-full transition-all duration-500', getIntegrityBg(session.integrityScore))} style={{ width: `${session.integrityScore}%` }} />
            </div>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground italic">Awaiting interview</p>
        )}
      </CardContent>
    </Card>
  )
}

// ─── Sidebar ──────────────────────────────────────────────────────────────────

function AppSidebar({ currentScreen, setScreen, collapsed, setCollapsed }: { currentScreen: ScreenName; setScreen: (s: ScreenName) => void; collapsed: boolean; setCollapsed: (v: boolean) => void }) {
  const navItems: { icon: React.ElementType; label: string; screen: ScreenName }[] = [
    { icon: LayoutDashboard, label: 'Dashboard', screen: 'dashboard' },
    { icon: Calendar, label: 'Sessions', screen: 'dashboard' },
    { icon: Users, label: 'Candidates', screen: 'candidates' },
    { icon: Settings, label: 'Settings', screen: 'settings' },
  ]

  return (
    <div className={cn('h-screen flex flex-col border-r border-[hsl(20,18%,12%)] bg-[hsl(20,28%,6%)] transition-all duration-300', collapsed ? 'w-16' : 'w-60')}>
      <div className="flex items-center justify-between p-4 border-b border-[hsl(20,18%,12%)]">
        {!collapsed && (
          <div className="flex items-center gap-2">
            <Shield className="h-6 w-6 text-[hsl(36,60%,31%)]" />
            <span className="font-serif font-bold text-lg">InterviewAI</span>
          </div>
        )}
        <button onClick={() => setCollapsed(!collapsed)} className="p-1.5 rounded-md hover:bg-secondary transition-colors">
          {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </button>
      </div>
      <nav className="flex-1 p-3 space-y-1">
        {navItems.map((item) => {
          const isActive = currentScreen === item.screen
          return (
            <button key={item.label} onClick={() => setScreen(item.screen)} className={cn('w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-all duration-200', isActive ? 'bg-[hsl(20,18%,12%)] text-[hsl(36,60%,31%)]' : 'text-muted-foreground hover:bg-secondary hover:text-foreground')}>
              <item.icon className="h-5 w-5 shrink-0" />
              {!collapsed && <span className="font-sans">{item.label}</span>}
            </button>
          )
        })}
      </nav>
      {!collapsed && (
        <div className="p-4 border-t border-[hsl(20,18%,12%)]">
          <div className="flex items-center gap-2">
            <div className="h-2 w-2 rounded-full bg-green-400" />
            <span className="text-xs text-muted-foreground">System Online</span>
          </div>
        </div>
      )}
    </div>
  )
}

// ─── Dashboard Screen ─────────────────────────────────────────────────────────

function DashboardScreen({
  sessions, setScreen, setActiveSession, sampleMode
}: {
  sessions: InterviewSession[]; setScreen: (s: ScreenName) => void; setActiveSession: (s: InterviewSession) => void; sampleMode: boolean
}) {
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [roleFilter, setRoleFilter] = useState('all')

  const filteredSessions = sessions.filter(s => {
    const matchSearch = s.candidateName.toLowerCase().includes(searchQuery.toLowerCase()) || s.jobRole.toLowerCase().includes(searchQuery.toLowerCase())
    const matchStatus = statusFilter === 'all' || s.status === statusFilter
    const matchRole = roleFilter === 'all' || s.jobRole === roleFilter
    return matchSearch && matchStatus && matchRole
  })

  const totalSessions = sessions.length
  const activeSessions = sessions.filter(s => s.status === 'active').length
  const flaggedSessions = sessions.filter(s => s.status === 'flagged').length
  const completedSessions = sessions.filter(s => s.status === 'completed').length

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-serif font-bold">Interview Dashboard</h1>
          <p className="text-muted-foreground text-sm mt-1 font-sans">Manage and monitor all interview sessions</p>
        </div>
        <Button onClick={() => setScreen('create-session')} className="bg-[hsl(36,60%,31%)] hover:bg-[hsl(36,60%,36%)] text-[hsl(35,20%,95%)]">
          <Plus className="h-4 w-4 mr-2" /> Create Session
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Total Sessions" value={totalSessions} icon={FileText} accent="bg-secondary" />
        <StatCard title="Active Sessions" value={activeSessions} icon={Play} accent="bg-blue-900/40" />
        <StatCard title="Flagged Sessions" value={flaggedSessions} icon={AlertTriangle} accent="bg-red-900/40" />
        <StatCard title="Completed" value={completedSessions} icon={CheckCircle} accent="bg-[hsl(36,60%,31%)]/20" />
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Search candidates or roles..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="pl-10 bg-card border-border" />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-full sm:w-[160px] bg-card border-border">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Status</SelectItem>
            <SelectItem value="pending">Pending</SelectItem>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="completed">Completed</SelectItem>
            <SelectItem value="flagged">Flagged</SelectItem>
          </SelectContent>
        </Select>
        <Select value={roleFilter} onValueChange={setRoleFilter}>
          <SelectTrigger className="w-full sm:w-[180px] bg-card border-border">
            <SelectValue placeholder="Role" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Roles</SelectItem>
            {JOB_ROLES.map(role => <SelectItem key={role} value={role}>{role}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      {filteredSessions.length === 0 ? (
        <Card className="bg-card border-border">
          <CardContent className="p-12 text-center">
            <FileText className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
            <h3 className="font-serif text-lg font-semibold mb-2">No sessions found</h3>
            <p className="text-muted-foreground text-sm mb-4">Create a new interview session to get started</p>
            <Button onClick={() => setScreen('create-session')} className="bg-[hsl(36,60%,31%)] hover:bg-[hsl(36,60%,36%)] text-[hsl(35,20%,95%)]">
              <Plus className="h-4 w-4 mr-2" /> Create Session
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredSessions.map(session => (
            <SessionCard key={session.id} session={session} onClick={() => {
              setActiveSession(session)
              if (session.status === 'completed' || session.status === 'flagged') {
                setScreen('session-review')
              } else if (session.status === 'active') {
                setScreen('interview')
              } else {
                setScreen('session-review')
              }
            }} />
          ))}
        </div>
      )}

      <Card className="bg-card border-border shadow-lg">
        <CardContent className="p-4">
          <div className="flex items-center gap-4 text-xs text-muted-foreground flex-wrap">
            <span className="font-sans font-medium">Powered by:</span>
            <div className="flex items-center gap-1.5">
              <Brain className="h-3.5 w-3.5 text-[hsl(36,60%,31%)]" />
              <span>Interview Conductor Agent</span>
            </div>
            <Separator orientation="vertical" className="h-4 hidden sm:block" />
            <div className="flex items-center gap-1.5">
              <BarChart3 className="h-3.5 w-3.5 text-[hsl(36,60%,31%)]" />
              <span>Interview Evaluation Agent</span>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

// ─── Create Session Screen ────────────────────────────────────────────────────

function CreateSessionScreen({ onCreateSession, setScreen }: { onCreateSession: (session: InterviewSession) => void; setScreen: (s: ScreenName) => void }) {
  const [formData, setFormData] = useState({
    candidateName: '', candidateEmail: '', jobRole: '', customQuestions: '',
    timeLimit: 45, numberOfQuestions: 5,
    faceDetection: 70, eyeTracking: 60, noiseTolerance: 50,
  })
  const [error, setError] = useState('')

  const handleCreate = () => {
    if (!formData.candidateName.trim() || !formData.candidateEmail.trim() || !formData.jobRole) {
      setError('Please fill in all required fields')
      return
    }
    const questions = formData.customQuestions.split('\n').filter(q => q.trim())
    const session: InterviewSession = {
      id: generateUUID(),
      candidateName: formData.candidateName.trim(),
      candidateEmail: formData.candidateEmail.trim(),
      jobRole: formData.jobRole,
      status: 'pending',
      createdAt: new Date().toISOString(),
      questions,
      timeLimit: formData.timeLimit,
      numberOfQuestions: formData.numberOfQuestions,
      integrityScore: 0,
      integrityEvents: [],
      transcript: [],
      cheatingSettings: {
        faceDetectionSensitivity: formData.faceDetection,
        eyeTrackingThreshold: formData.eyeTracking,
        noiseTolerance: formData.noiseTolerance,
      },
    }
    onCreateSession(session)
    setScreen('dashboard')
  }

  return (
    <div className="p-6">
      <div className="max-w-2xl mx-auto">
        <button onClick={() => setScreen('dashboard')} className="flex items-center gap-2 text-muted-foreground hover:text-foreground mb-6 transition-colors">
          <ArrowLeft className="h-4 w-4" /> Back to Dashboard
        </button>
        <h1 className="text-2xl font-serif font-bold mb-1">Create Interview Session</h1>
        <p className="text-muted-foreground text-sm mb-6 font-sans">Configure a new interview for a candidate</p>

        {error && <div className="mb-4"><InlineAlert message={error} type="error" onDismiss={() => setError('')} /></div>}

        <div className="space-y-6">
          <Card className="bg-card border-border shadow-lg">
            <CardHeader className="pb-3"><CardTitle className="text-base font-serif">Candidate Information</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label className="font-sans text-sm">Candidate Name *</Label>
                <Input placeholder="Full name" value={formData.candidateName} onChange={(e) => setFormData(prev => ({ ...prev, candidateName: e.target.value }))} className="bg-secondary border-border" />
              </div>
              <div className="space-y-2">
                <Label className="font-sans text-sm">Candidate Email *</Label>
                <Input type="email" placeholder="email@example.com" value={formData.candidateEmail} onChange={(e) => setFormData(prev => ({ ...prev, candidateEmail: e.target.value }))} className="bg-secondary border-border" />
              </div>
            </CardContent>
          </Card>

          <Card className="bg-card border-border shadow-lg">
            <CardHeader className="pb-3"><CardTitle className="text-base font-serif">Job Configuration</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label className="font-sans text-sm">Job Role *</Label>
                <Select value={formData.jobRole} onValueChange={(v) => setFormData(prev => ({ ...prev, jobRole: v }))}>
                  <SelectTrigger className="bg-secondary border-border"><SelectValue placeholder="Select a role" /></SelectTrigger>
                  <SelectContent>
                    {JOB_ROLES.map(role => <SelectItem key={role} value={role}>{role}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="font-sans text-sm">Custom Questions (one per line)</Label>
                <Textarea placeholder="Enter custom interview questions..." rows={4} value={formData.customQuestions} onChange={(e) => setFormData(prev => ({ ...prev, customQuestions: e.target.value }))} className="bg-secondary border-border" />
              </div>
            </CardContent>
          </Card>

          <Card className="bg-card border-border shadow-lg">
            <CardHeader className="pb-3"><CardTitle className="text-base font-serif">Interview Settings</CardTitle></CardHeader>
            <CardContent className="space-y-6">
              <div className="space-y-3">
                <div className="flex justify-between">
                  <Label className="font-sans text-sm">Time Limit</Label>
                  <span className="text-sm text-[hsl(36,60%,31%)] font-medium">{formData.timeLimit} min</span>
                </div>
                <Slider value={[formData.timeLimit]} onValueChange={([v]) => setFormData(prev => ({ ...prev, timeLimit: v }))} min={15} max={90} step={5} />
              </div>
              <div className="space-y-3">
                <div className="flex justify-between">
                  <Label className="font-sans text-sm">Number of Questions</Label>
                  <span className="text-sm text-[hsl(36,60%,31%)] font-medium">{formData.numberOfQuestions}</span>
                </div>
                <Slider value={[formData.numberOfQuestions]} onValueChange={([v]) => setFormData(prev => ({ ...prev, numberOfQuestions: v }))} min={3} max={15} step={1} />
              </div>
            </CardContent>
          </Card>

          <Card className="bg-card border-border shadow-lg">
            <CardHeader className="pb-3"><CardTitle className="text-base font-serif">Cheating Detection Sensitivity</CardTitle></CardHeader>
            <CardContent className="space-y-6">
              <div className="space-y-3">
                <div className="flex justify-between">
                  <Label className="font-sans text-sm flex items-center gap-2"><Camera className="h-4 w-4" /> Face Detection</Label>
                  <span className="text-sm text-muted-foreground">{formData.faceDetection}%</span>
                </div>
                <Slider value={[formData.faceDetection]} onValueChange={([v]) => setFormData(prev => ({ ...prev, faceDetection: v }))} min={0} max={100} step={5} />
              </div>
              <div className="space-y-3">
                <div className="flex justify-between">
                  <Label className="font-sans text-sm flex items-center gap-2"><Eye className="h-4 w-4" /> Eye Tracking</Label>
                  <span className="text-sm text-muted-foreground">{formData.eyeTracking}%</span>
                </div>
                <Slider value={[formData.eyeTracking]} onValueChange={([v]) => setFormData(prev => ({ ...prev, eyeTracking: v }))} min={0} max={100} step={5} />
              </div>
              <div className="space-y-3">
                <div className="flex justify-between">
                  <Label className="font-sans text-sm flex items-center gap-2"><Volume2 className="h-4 w-4" /> Noise Tolerance</Label>
                  <span className="text-sm text-muted-foreground">{formData.noiseTolerance}%</span>
                </div>
                <Slider value={[formData.noiseTolerance]} onValueChange={([v]) => setFormData(prev => ({ ...prev, noiseTolerance: v }))} min={0} max={100} step={5} />
              </div>
            </CardContent>
          </Card>

          <div className="flex gap-3 justify-end">
            <Button variant="outline" onClick={() => setScreen('dashboard')} className="border-border">Cancel</Button>
            <Button onClick={handleCreate} className="bg-[hsl(36,60%,31%)] hover:bg-[hsl(36,60%,36%)] text-[hsl(35,20%,95%)]">Create Session</Button>
          </div>
        </div>
      </div>
    </div>
  )
}

// ─── Interview Screen (Full-Screen) ───────────────────────────────────────────

function InterviewScreen({
  session, updateSession, setScreen
}: {
  session: InterviewSession; updateSession: (s: InterviewSession) => void; setScreen: (s: ScreenName) => void
}) {
  const [phase, setPhase] = useState<'env-check' | 'passphrase' | 'face-capture' | 'interview'>('env-check')
  const [envChecks, setEnvChecks] = useState({ camera: false, mic: false, network: false })
  const [passphraseRecorded, setPassphraseRecorded] = useState(false)
  const [faceCaptured, setFaceCaptured] = useState(false)
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(false)
  const [transcript, setTranscript] = useState<TranscriptEntry[]>(() => Array.isArray(session?.transcript) ? session.transcript : [])
  const [integrityEvents, setIntegrityEvents] = useState<IntegrityEvent[]>(() => Array.isArray(session?.integrityEvents) ? session.integrityEvents : [])
  const [timeLeft, setTimeLeft] = useState(session.timeLimit * 60)
  const [alerts, setAlerts] = useState<{ id: string; message: string }[]>([])
  const [agentError, setAgentError] = useState('')
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const integrityTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const endedRef = useRef(false)

  const integrityScore = Math.max(0, 100 - integrityEvents.length * 12)

  // Env check simulation
  useEffect(() => {
    if (phase === 'env-check') {
      const t1 = setTimeout(() => setEnvChecks(prev => ({ ...prev, camera: true })), 800)
      const t2 = setTimeout(() => setEnvChecks(prev => ({ ...prev, mic: true })), 1500)
      const t3 = setTimeout(() => setEnvChecks(prev => ({ ...prev, network: true })), 2200)
      return () => { clearTimeout(t1); clearTimeout(t2); clearTimeout(t3) }
    }
  }, [phase])

  const handleEndInterview = useCallback(() => {
    if (endedRef.current) return
    endedRef.current = true
    if (integrityTimerRef.current) clearTimeout(integrityTimerRef.current)
    const finalScore = Math.max(0, 100 - integrityEvents.length * 12)
    const updated: InterviewSession = {
      ...session,
      status: finalScore < 60 ? 'flagged' : 'completed',
      transcript,
      integrityEvents,
      integrityScore: finalScore,
    }
    updateSession(updated)
    setScreen('session-review')
  }, [integrityEvents, transcript, session, updateSession, setScreen])

  // Timer countdown
  useEffect(() => {
    if (phase !== 'interview') return
    const interval = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 1) {
          clearInterval(interval)
          handleEndInterview()
          return 0
        }
        return prev - 1
      })
    }, 1000)
    return () => clearInterval(interval)
  }, [phase, handleEndInterview])

  // Simulated integrity events
  useEffect(() => {
    if (phase !== 'interview') return
    const scheduleEvent = () => {
      const delay = 30000 + Math.random() * 30000
      integrityTimerRef.current = setTimeout(() => {
        const eventType = INTEGRITY_EVENT_TYPES[Math.floor(Math.random() * INTEGRITY_EVENT_TYPES.length)]
        const newEvent: IntegrityEvent = {
          id: generateUUID(),
          timestamp: new Date().toISOString(),
          type: eventType.type,
          severity: eventType.severity,
          description: eventType.description,
        }
        setIntegrityEvents(prev => [...prev, newEvent])
        const alertId = generateUUID()
        setAlerts(prev => [...prev, { id: alertId, message: eventType.description }])
        setTimeout(() => setAlerts(prev => prev.filter(a => a.id !== alertId)), 4000)
        scheduleEvent()
      }, delay)
    }
    scheduleEvent()
    return () => { if (integrityTimerRef.current) clearTimeout(integrityTimerRef.current) }
  }, [phase])

  // Scroll to bottom on new messages
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [transcript.length])

  // Start interview with greeting
  const startInterview = async () => {
    setPhase('interview')
    setLoading(true)
    setActiveAgentId(CONDUCTOR_AGENT_ID)
    try {
      const customQText = session.questions.length > 0 ? ' Use these custom questions: ' + session.questions.join('; ') : ' Generate appropriate interview questions for this role.'
      const msg = `Start a new interview for the role of ${session.jobRole}. The candidate is ${session.candidateName}.${customQText} Number of questions: ${session.numberOfQuestions}. Time limit: ${session.timeLimit} minutes.`
      const result = await callAIAgent(msg, CONDUCTOR_AGENT_ID)
      if (result.success && result.response?.status === 'success') {
        const data = result.response.result
        const agentMessage = data?.greeting || data?.current_question || 'Welcome to the interview. Let us begin.'
        const entry: TranscriptEntry = { id: generateUUID(), timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), speaker: 'agent', message: agentMessage }
        setTranscript(prev => [...prev, entry])
      } else {
        setAgentError(result.error || 'Failed to start interview')
      }
    } catch {
      setAgentError('Failed to connect to interview agent')
    } finally {
      setLoading(false)
      setActiveAgentId(null)
    }
  }

  const handleSendMessage = async () => {
    if (!message.trim() || loading) return
    const userMsg = message.trim()
    setMessage('')

    const candidateEntry: TranscriptEntry = { id: generateUUID(), timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), speaker: 'candidate', message: userMsg }
    setTranscript(prev => [...prev, candidateEntry])

    setLoading(true)
    setAgentError('')
    setActiveAgentId(CONDUCTOR_AGENT_ID)
    try {
      const result = await callAIAgent(userMsg, CONDUCTOR_AGENT_ID)
      if (result.success && result.response?.status === 'success') {
        const data = result.response.result
        const agentMessage = data?.current_question || data?.response_assessment || data?.greeting || 'Thank you for your response. Let me ask the next question.'
        const agentEntry: TranscriptEntry = { id: generateUUID(), timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), speaker: 'agent', message: agentMessage }
        setTranscript(prev => [...prev, agentEntry])

        if (data?.interview_status === 'completed') {
          handleEndInterview()
        }
      } else {
        setAgentError(result.error || 'Failed to get response')
      }
    } catch {
      setAgentError('Failed to connect to interview agent')
    } finally {
      setLoading(false)
      setActiveAgentId(null)
    }
  }

  // Pre-interview: Environment check
  if (phase === 'env-check') {
    return (
      <div style={THEME_VARS} className="min-h-screen bg-background text-foreground flex items-center justify-center p-6">
        <Card className="bg-card border-border shadow-2xl max-w-md w-full">
          <CardHeader>
            <CardTitle className="font-serif text-xl text-center">Environment Check</CardTitle>
            <CardDescription className="text-center font-sans">Verifying your setup before the interview</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between p-3 rounded-lg bg-secondary">
              <div className="flex items-center gap-3"><Camera className="h-5 w-5" /><span className="font-sans text-sm">Camera</span></div>
              {envChecks.camera ? <CheckCircle className="h-5 w-5 text-green-400" /> : <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />}
            </div>
            <div className="flex items-center justify-between p-3 rounded-lg bg-secondary">
              <div className="flex items-center gap-3"><Mic className="h-5 w-5" /><span className="font-sans text-sm">Microphone</span></div>
              {envChecks.mic ? <CheckCircle className="h-5 w-5 text-green-400" /> : <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />}
            </div>
            <div className="flex items-center justify-between p-3 rounded-lg bg-secondary">
              <div className="flex items-center gap-3"><Monitor className="h-5 w-5" /><span className="font-sans text-sm">Network</span></div>
              {envChecks.network ? <CheckCircle className="h-5 w-5 text-green-400" /> : <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />}
            </div>
            <Button disabled={!envChecks.camera || !envChecks.mic || !envChecks.network} onClick={() => setPhase('passphrase')} className="w-full bg-[hsl(36,60%,31%)] hover:bg-[hsl(36,60%,36%)] text-[hsl(35,20%,95%)] mt-4">
              Continue
            </Button>
            <Button variant="outline" onClick={() => setScreen('dashboard')} className="w-full border-border">Cancel</Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  // Pre-interview: Passphrase verification
  if (phase === 'passphrase') {
    return (
      <div style={THEME_VARS} className="min-h-screen bg-background text-foreground flex items-center justify-center p-6">
        <Card className="bg-card border-border shadow-2xl max-w-md w-full">
          <CardHeader>
            <CardTitle className="font-serif text-xl text-center">Voice Verification</CardTitle>
            <CardDescription className="text-center font-sans">Please read the phrase below aloud</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="p-4 rounded-lg bg-secondary text-center">
              <p className="font-serif text-lg italic">&quot;The quick brown fox jumps over the lazy dog&quot;</p>
            </div>
            <Button onClick={() => setPassphraseRecorded(true)} className={cn('w-full', passphraseRecorded ? 'bg-green-700 hover:bg-green-800' : 'bg-destructive hover:bg-destructive/90')}>
              {passphraseRecorded ? <><CheckCircle className="h-4 w-4 mr-2" /> Verified</> : <><Radio className="h-4 w-4 mr-2" /> Record</>}
            </Button>
            <Button disabled={!passphraseRecorded} onClick={() => setPhase('face-capture')} className="w-full bg-[hsl(36,60%,31%)] hover:bg-[hsl(36,60%,36%)] text-[hsl(35,20%,95%)]">
              Continue
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  // Pre-interview: Face capture
  if (phase === 'face-capture') {
    return (
      <div style={THEME_VARS} className="min-h-screen bg-background text-foreground flex items-center justify-center p-6">
        <Card className="bg-card border-border shadow-2xl max-w-md w-full">
          <CardHeader>
            <CardTitle className="font-serif text-xl text-center">Face Registration</CardTitle>
            <CardDescription className="text-center font-sans">Position your face in the center of the frame</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="aspect-video rounded-lg bg-secondary flex items-center justify-center border border-border">
              {faceCaptured ? (
                <div className="text-center">
                  <CheckCircle className="h-12 w-12 text-green-400 mx-auto mb-2" />
                  <p className="text-sm text-green-400">Face captured successfully</p>
                </div>
              ) : (
                <div className="text-center">
                  <Camera className="h-12 w-12 text-muted-foreground mx-auto mb-2" />
                  <p className="text-sm text-muted-foreground">Camera preview</p>
                </div>
              )}
            </div>
            <Button onClick={() => setFaceCaptured(true)} disabled={faceCaptured} className="w-full bg-secondary hover:bg-muted text-foreground border border-border">
              <Camera className="h-4 w-4 mr-2" /> {faceCaptured ? 'Captured' : 'Capture Face'}
            </Button>
            <Button disabled={!faceCaptured} onClick={startInterview} className="w-full bg-[hsl(36,60%,31%)] hover:bg-[hsl(36,60%,36%)] text-[hsl(35,20%,95%)]">
              {loading ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Starting...</> : 'Begin Interview'}
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  // Main interview interface
  return (
    <div style={THEME_VARS} className="min-h-screen bg-background text-foreground flex flex-col">
      {/* Top Status Bar */}
      <div className="flex items-center justify-between px-4 sm:px-6 py-3 border-b border-border bg-card">
        <div className="flex items-center gap-2">
          <Clock className="h-4 w-4 text-muted-foreground" />
          <span className={cn('font-mono text-lg font-bold', timeLeft < 300 ? 'text-red-400' : 'text-foreground')}>{formatTime(timeLeft)}</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="h-2.5 w-2.5 rounded-full bg-red-500 animate-pulse" />
          <span className="text-sm text-red-400 font-sans">Recording</span>
        </div>
        <div className="flex items-center gap-3">
          <div className={cn('h-3 w-3 rounded-full', integrityScore >= 80 ? 'bg-green-400' : integrityScore >= 50 ? 'bg-yellow-400' : 'bg-red-400')} />
          <span className="text-sm text-muted-foreground font-sans hidden sm:inline">Integrity</span>
          <Button variant="destructive" size="sm" onClick={handleEndInterview} className="ml-2">
            End Interview
          </Button>
        </div>
      </div>

      {/* Integrity Alerts */}
      <div className="fixed top-16 right-4 z-50 space-y-2 w-72 sm:w-80">
        {alerts.map(alert => (
          <div key={alert.id} className="flex items-center gap-2 px-4 py-3 rounded-lg bg-red-900/60 border border-red-700 text-red-200 text-sm shadow-xl">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span>{alert.message}</span>
          </div>
        ))}
      </div>

      {/* Chat Area */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
        <div className="flex-1 flex flex-col min-h-0">
          <div className="flex-1 overflow-y-auto p-4 sm:p-6" ref={scrollRef}>
            <div className="space-y-4 max-w-3xl mx-auto pb-4">
              {transcript.map(entry => (
                <div key={entry.id} className={cn('flex', entry.speaker === 'candidate' ? 'justify-end' : 'justify-start')}>
                  <div className={cn('max-w-[85%] sm:max-w-[75%] rounded-xl px-4 py-3 shadow-md', entry.speaker === 'agent' ? 'bg-card border border-border' : 'bg-[hsl(36,60%,31%)] text-[hsl(35,20%,95%)]')}>
                    <div className="flex items-center gap-2 mb-1">
                      {entry.speaker === 'agent' ? <Brain className="h-3.5 w-3.5 text-[hsl(36,60%,31%)]" /> : <UserCheck className="h-3.5 w-3.5" />}
                      <span className="text-xs opacity-70">{entry.speaker === 'agent' ? 'Interviewer' : 'You'} -- {entry.timestamp}</span>
                    </div>
                    <div className="text-sm leading-relaxed">{renderMarkdown(entry.message)}</div>
                  </div>
                </div>
              ))}
              {loading && (
                <div className="flex justify-start">
                  <div className="max-w-[75%] rounded-xl px-4 py-3 bg-card border border-border">
                    <div className="flex items-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin text-[hsl(36,60%,31%)]" />
                      <span className="text-sm text-muted-foreground">Thinking...</span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {agentError && (
            <div className="px-4 sm:px-6 pb-2">
              <InlineAlert message={agentError} type="error" onDismiss={() => setAgentError('')} />
            </div>
          )}

          {/* Input */}
          <div className="p-4 border-t border-border bg-card">
            <div className="flex gap-3 max-w-3xl mx-auto">
              <Input placeholder="Type your answer..." value={message} onChange={(e) => setMessage(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSendMessage() } }} className="flex-1 bg-secondary border-border" disabled={loading} />
              <Button onClick={handleSendMessage} disabled={loading || !message.trim()} className="bg-[hsl(36,60%,31%)] hover:bg-[hsl(36,60%,36%)] text-[hsl(35,20%,95%)] px-4">
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              </Button>
            </div>
          </div>
        </div>

        {/* Self-view sidebar */}
        <div className="hidden lg:flex flex-col w-64 border-l border-border p-4 space-y-4">
          <div className="aspect-video rounded-lg bg-secondary border border-border flex items-center justify-center">
            <Video className="h-8 w-8 text-muted-foreground" />
          </div>
          <div className="flex flex-col items-center space-y-2">
            <h4 className="text-xs font-sans font-medium text-muted-foreground">Integrity Monitor</h4>
            <IntegrityScoreCircle score={integrityScore} size={80} />
            <p className="text-xs text-muted-foreground text-center">{integrityEvents.length} event{integrityEvents.length !== 1 ? 's' : ''} detected</p>
          </div>
          {activeAgentId && (
            <div className="flex items-center gap-2 text-xs text-[hsl(36,60%,31%)]">
              <Loader2 className="h-3 w-3 animate-spin" />
              <span>Agent processing...</span>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// ─── Session Review Screen ────────────────────────────────────────────────────

function SessionReviewScreen({
  session, updateSession, setScreen, setEvaluationReport
}: {
  session: InterviewSession; updateSession: (s: InterviewSession) => void; setScreen: (s: ScreenName) => void; setEvaluationReport: (r: EvaluationReport) => void
}) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [notes, setNotes] = useState('')
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)

  const transcript = Array.isArray(session?.transcript) ? session.transcript : []
  const integrityEvents = Array.isArray(session?.integrityEvents) ? session.integrityEvents : []

  const faceEvents = integrityEvents.filter(e => e.type === 'face_detection').length
  const eyeEvents = integrityEvents.filter(e => e.type === 'eye_tracking').length
  const tabEvents = integrityEvents.filter(e => e.type === 'tab_switch').length
  const noiseEvents = integrityEvents.filter(e => e.type === 'background_noise').length
  const copyEvents = integrityEvents.filter(e => e.type === 'copy_paste').length
  const lipEvents = integrityEvents.filter(e => e.type === 'lip_sync').length

  const handleEvaluate = async () => {
    setLoading(true)
    setError('')
    setActiveAgentId(EVALUATOR_AGENT_ID)
    try {
      const transcriptText = transcript.map(t => `[${t.speaker === 'agent' ? 'Interviewer' : 'Candidate'}] ${t.message}`).join('\n')
      const eventsText = integrityEvents.map(e => `[${e.severity.toUpperCase()}] ${e.type}: ${e.description} at ${e.timestamp}`).join('\n')

      const evalMessage = `Evaluate this interview candidate.

Job Role: ${session.jobRole}
Candidate: ${session.candidateName}
Integrity Score: ${session.integrityScore}/100

Interview Transcript:
${transcriptText || 'No transcript available'}

Integrity Events:
${eventsText || 'No integrity violations detected'}

HR Notes: ${notes || 'None'}

Please provide a comprehensive evaluation with competency scores, integrity assessment, strengths, concerns, and a hire/no-hire recommendation.`

      const result = await callAIAgent(evalMessage, EVALUATOR_AGENT_ID)
      if (result.success && result.response?.status === 'success') {
        const data = result.response.result
        const report: EvaluationReport = {
          candidateSummary: data?.candidate_summary ?? '',
          overallScore: typeof data?.overall_score === 'number' ? data.overall_score : 0,
          competencyScores: Array.isArray(data?.competency_scores) ? data.competency_scores.map((c: { competency?: string; score?: number; feedback?: string }) => ({
            competency: c?.competency ?? 'Unknown',
            score: typeof c?.score === 'number' ? c.score : 0,
            feedback: c?.feedback ?? '',
          })) : [],
          integrityAssessment: {
            integrityScore: typeof data?.integrity_assessment?.integrity_score === 'number' ? data.integrity_assessment.integrity_score : session.integrityScore,
            violationsSummary: data?.integrity_assessment?.violations_summary ?? 'No data',
            severityLevel: data?.integrity_assessment?.severity_level ?? 'unknown',
          },
          strengths: Array.isArray(data?.strengths) ? data.strengths : [],
          concerns: Array.isArray(data?.concerns) ? data.concerns : [],
          recommendation: data?.recommendation ?? 'unknown',
          recommendationRationale: data?.recommendation_rationale ?? '',
          detailedFeedback: data?.detailed_feedback ?? '',
        }
        const updated = { ...session, evaluationReport: report }
        updateSession(updated)
        setEvaluationReport(report)
        setScreen('evaluation-report')
      } else {
        setError(result.error || 'Failed to evaluate candidate')
      }
    } catch {
      setError('Failed to connect to evaluation agent')
    } finally {
      setLoading(false)
      setActiveAgentId(null)
    }
  }

  const handleStartInterview = () => {
    updateSession({ ...session, status: 'active' })
    setScreen('interview')
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div className="flex items-center gap-3">
          <button onClick={() => setScreen('dashboard')} className="p-2 rounded-lg hover:bg-secondary transition-colors">
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div>
            <h1 className="text-2xl font-serif font-bold">{session.candidateName}</h1>
            <div className="flex items-center gap-2 mt-1">
              <span className="text-sm text-muted-foreground font-sans">{session.jobRole}</span>
              <Badge className={cn('text-xs', getStatusColor(session.status))}>{session.status}</Badge>
            </div>
          </div>
        </div>
        {session.status === 'pending' && (
          <Button onClick={handleStartInterview} className="bg-[hsl(36,60%,31%)] hover:bg-[hsl(36,60%,36%)] text-[hsl(35,20%,95%)]">
            <Play className="h-4 w-4 mr-2" /> Start Interview
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        {/* Left Column - Transcript */}
        <div className="lg:col-span-3 space-y-4">
          <Card className="bg-card border-border shadow-lg">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-serif flex items-center gap-2">
                <FileText className="h-4 w-4 text-[hsl(36,60%,31%)]" /> Interview Transcript
              </CardTitle>
            </CardHeader>
            <CardContent>
              {transcript.length === 0 ? (
                <div className="text-center py-8">
                  <FileText className="h-10 w-10 mx-auto text-muted-foreground mb-3" />
                  <p className="text-sm text-muted-foreground">No transcript available yet</p>
                </div>
              ) : (
                <ScrollArea className="h-[500px] pr-4">
                  <div className="space-y-4">
                    {transcript.map(entry => (
                      <div key={entry.id} className={cn('rounded-lg p-3', entry.speaker === 'agent' ? 'bg-secondary border-l-2 border-[hsl(36,60%,31%)]' : 'bg-muted border-l-2 border-muted-foreground')}>
                        <div className="flex items-center gap-2 mb-1.5">
                          <span className={cn('text-xs font-medium', entry.speaker === 'agent' ? 'text-[hsl(36,60%,31%)]' : 'text-muted-foreground')}>
                            {entry.speaker === 'agent' ? 'Interviewer' : 'Candidate'}
                          </span>
                          <span className="text-xs text-muted-foreground">{entry.timestamp}</span>
                        </div>
                        <div className="text-sm leading-relaxed">{renderMarkdown(entry.message)}</div>
                      </div>
                    ))}
                  </div>
                </ScrollArea>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right Column - Integrity */}
        <div className="lg:col-span-2 space-y-4">
          <Card className="bg-card border-border shadow-lg">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-serif flex items-center gap-2">
                <Shield className="h-4 w-4 text-[hsl(36,60%,31%)]" /> Integrity Score
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col items-center">
              <IntegrityScoreCircle score={session.integrityScore} size={140} />
            </CardContent>
          </Card>

          <Card className="bg-card border-border shadow-lg">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-serif">Violation Summary</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2 text-sm">
                <div className="flex items-center justify-between"><span className="flex items-center gap-2 text-muted-foreground"><Camera className="h-3.5 w-3.5" /> Face Detection</span><span className="font-medium">{faceEvents}</span></div>
                <div className="flex items-center justify-between"><span className="flex items-center gap-2 text-muted-foreground"><Eye className="h-3.5 w-3.5" /> Eye Tracking</span><span className="font-medium">{eyeEvents}</span></div>
                <div className="flex items-center justify-between"><span className="flex items-center gap-2 text-muted-foreground"><Monitor className="h-3.5 w-3.5" /> Tab Switches</span><span className="font-medium">{tabEvents}</span></div>
                <div className="flex items-center justify-between"><span className="flex items-center gap-2 text-muted-foreground"><Volume2 className="h-3.5 w-3.5" /> Noise Events</span><span className="font-medium">{noiseEvents}</span></div>
                <div className="flex items-center justify-between"><span className="flex items-center gap-2 text-muted-foreground"><Copy className="h-3.5 w-3.5" /> Copy/Paste</span><span className="font-medium">{copyEvents}</span></div>
                <div className="flex items-center justify-between"><span className="flex items-center gap-2 text-muted-foreground"><Mic className="h-3.5 w-3.5" /> Lip Sync</span><span className="font-medium">{lipEvents}</span></div>
              </div>
            </CardContent>
          </Card>

          {integrityEvents.length > 0 && (
            <Card className="bg-card border-border shadow-lg">
              <CardHeader className="pb-3">
                <CardTitle className="text-base font-serif">Integrity Timeline</CardTitle>
              </CardHeader>
              <CardContent>
                <ScrollArea className="h-[200px] pr-2">
                  <div className="space-y-3">
                    {integrityEvents.map((evt, idx) => (
                      <div key={evt.id} className="flex items-start gap-3">
                        <div className="flex flex-col items-center">
                          <div className={cn('h-2.5 w-2.5 rounded-full mt-1.5', evt.severity === 'high' ? 'bg-red-400' : evt.severity === 'medium' ? 'bg-yellow-400' : 'bg-blue-400')} />
                          {idx < integrityEvents.length - 1 && <div className="w-px flex-1 bg-border mt-1" />}
                        </div>
                        <div className="flex-1 pb-3">
                          <p className="text-sm">{evt.description}</p>
                          <div className="flex items-center gap-2 mt-1">
                            <span className="text-xs text-muted-foreground">{new Date(evt.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                            <Badge className={cn('text-[10px] px-1.5 py-0', getSeverityColor(evt.severity))}>{evt.severity}</Badge>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </ScrollArea>
              </CardContent>
            </Card>
          )}

          <Card className="bg-card border-border shadow-lg">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-serif">HR Notes</CardTitle>
            </CardHeader>
            <CardContent>
              <Textarea placeholder="Add notes about this interview..." rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} className="bg-secondary border-border text-sm" />
            </CardContent>
          </Card>
        </div>
      </div>

      {error && <InlineAlert message={error} type="error" onDismiss={() => setError('')} />}

      <div className="flex items-center justify-between flex-wrap gap-4">
        <Button variant="outline" onClick={() => setScreen('dashboard')} className="border-border">
          <ArrowLeft className="h-4 w-4 mr-2" /> Back to Dashboard
        </Button>
        <div className="flex items-center gap-3">
          {activeAgentId && (
            <div className="flex items-center gap-2 text-xs text-[hsl(36,60%,31%)]">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>Evaluating...</span>
            </div>
          )}
          {(session.status === 'completed' || session.status === 'flagged') && (
            <Button onClick={handleEvaluate} disabled={loading} className="bg-[hsl(36,60%,31%)] hover:bg-[hsl(36,60%,36%)] text-[hsl(35,20%,95%)]">
              {loading ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Evaluating...</> : <><Award className="h-4 w-4 mr-2" /> Evaluate Candidate</>}
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}

// ─── Evaluation Report Screen ─────────────────────────────────────────────────

function EvaluationReportScreen({
  session, report, setScreen
}: {
  session: InterviewSession; report: EvaluationReport; setScreen: (s: ScreenName) => void
}) {
  const [copied, setCopied] = useState(false)

  const competencyScores = Array.isArray(report?.competencyScores) ? report.competencyScores : []
  const strengths = Array.isArray(report?.strengths) ? report.strengths : []
  const concerns = Array.isArray(report?.concerns) ? report.concerns : []

  const getRecommendationStyle = (rec: string) => {
    const lower = (rec || '').toLowerCase()
    if (lower.includes('hire') && !lower.includes('no')) return { bg: 'bg-green-900/50', text: 'text-green-300', label: 'HIRE' }
    if (lower.includes('no') || lower.includes('reject')) return { bg: 'bg-red-900/50', text: 'text-red-300', label: 'NO HIRE' }
    return { bg: 'bg-yellow-900/50', text: 'text-yellow-300', label: 'MAYBE' }
  }

  const recStyle = getRecommendationStyle(report?.recommendation ?? '')

  const handleExport = async () => {
    const reportText = `INTERVIEW EVALUATION REPORT
=========================
Candidate: ${session.candidateName}
Role: ${session.jobRole}
Date: ${new Date(session.createdAt).toLocaleDateString()}
Overall Score: ${report?.overallScore ?? 0}/10
Recommendation: ${recStyle.label}

CANDIDATE SUMMARY:
${report?.candidateSummary ?? ''}

COMPETENCY SCORES:
${competencyScores.map(c => `- ${c.competency}: ${c.score}/10 - ${c.feedback}`).join('\n')}

INTEGRITY ASSESSMENT:
Score: ${report?.integrityAssessment?.integrityScore ?? 0}/100
Severity: ${report?.integrityAssessment?.severityLevel ?? 'N/A'}
${report?.integrityAssessment?.violationsSummary ?? ''}

STRENGTHS:
${strengths.map(s => `- ${s}`).join('\n')}

CONCERNS:
${concerns.map(c => `- ${c}`).join('\n')}

RECOMMENDATION RATIONALE:
${report?.recommendationRationale ?? ''}

DETAILED FEEDBACK:
${report?.detailedFeedback ?? ''}`

    const success = await copyToClipboard(reportText)
    if (success) {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }

  return (
    <div className="p-6">
      <div className="max-w-4xl mx-auto space-y-6">
        <button onClick={() => setScreen('session-review')} className="flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors">
          <ArrowLeft className="h-4 w-4" /> Back to Session Review
        </button>

        {/* Candidate Header */}
        <Card className="bg-card border-border shadow-lg">
          <CardContent className="p-6">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl font-serif font-bold">{session.candidateName}</h1>
                <p className="text-muted-foreground font-sans text-sm">{session.jobRole} -- {new Date(session.createdAt).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}</p>
              </div>
              <div className="flex items-center gap-4">
                <div className="text-center">
                  <div className="flex items-baseline gap-1">
                    <span className="text-4xl font-bold font-serif text-[hsl(36,60%,31%)]">{report?.overallScore ?? 0}</span>
                    <span className="text-lg text-muted-foreground">/10</span>
                  </div>
                  <div className="flex items-center gap-1 mt-1">
                    {Array.from({ length: 5 }, (_, i) => (
                      <Star key={i} className={cn('h-4 w-4', i < Math.round((report?.overallScore ?? 0) / 2) ? 'text-[hsl(36,60%,31%)] fill-[hsl(36,60%,31%)]' : 'text-muted')} />
                    ))}
                  </div>
                </div>
                <Badge className={cn('text-sm px-4 py-1.5 font-semibold', recStyle.bg, recStyle.text)}>{recStyle.label}</Badge>
              </div>
            </div>
            {report?.candidateSummary && (
              <div className="mt-4 pt-4 border-t border-border">
                <div className="text-sm leading-relaxed">{renderMarkdown(report.candidateSummary)}</div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Competency Scores */}
        {competencyScores.length > 0 && (
          <div>
            <h2 className="text-lg font-serif font-semibold mb-3 flex items-center gap-2">
              <BarChart3 className="h-5 w-5 text-[hsl(36,60%,31%)]" /> Competency Scores
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {competencyScores.map((comp, idx) => {
                const chartColors = ['hsl(27,61%,35%)', 'hsl(36,60%,31%)', 'hsl(30,50%,40%)', 'hsl(20,45%,45%)', 'hsl(15,55%,38%)']
                const barColor = chartColors[idx % chartColors.length]
                return (
                  <Card key={idx} className="bg-card border-border shadow-lg">
                    <CardContent className="p-4">
                      <div className="flex items-center justify-between mb-2">
                        <h3 className="font-sans font-medium text-sm">{comp.competency}</h3>
                        <span className="text-lg font-bold font-serif" style={{ color: barColor }}>{comp.score}/10</span>
                      </div>
                      <div className="w-full h-2 bg-secondary rounded-full overflow-hidden mb-3">
                        <div className="h-full rounded-full transition-all duration-700" style={{ width: `${(comp.score / 10) * 100}%`, backgroundColor: barColor }} />
                      </div>
                      <p className="text-xs text-muted-foreground leading-relaxed">{comp.feedback}</p>
                    </CardContent>
                  </Card>
                )
              })}
            </div>
          </div>
        )}

        {/* Integrity Assessment */}
        <Card className="bg-card border-border shadow-lg">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-serif flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-[hsl(36,60%,31%)]" /> Integrity Assessment
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col sm:flex-row items-start gap-6">
              <IntegrityScoreCircle score={report?.integrityAssessment?.integrityScore ?? session.integrityScore} size={100} />
              <div className="flex-1 space-y-2">
                <div className="flex items-center gap-2">
                  <span className="text-sm text-muted-foreground">Severity:</span>
                  <Badge className={cn('text-xs', getSeverityColor(report?.integrityAssessment?.severityLevel ?? 'low'))}>{report?.integrityAssessment?.severityLevel ?? 'N/A'}</Badge>
                </div>
                <div className="text-sm leading-relaxed">{renderMarkdown(report?.integrityAssessment?.violationsSummary ?? '')}</div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Strengths & Concerns */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card className="bg-card border-border shadow-lg">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-serif flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-green-400" /> Strengths
              </CardTitle>
            </CardHeader>
            <CardContent>
              {strengths.length > 0 ? (
                <ul className="space-y-2">
                  {strengths.map((s, i) => (
                    <li key={i} className="flex items-start gap-2 text-sm">
                      <CheckCircle className="h-4 w-4 text-green-400 shrink-0 mt-0.5" />
                      <span>{s}</span>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sm text-muted-foreground">No strengths noted</p>}
            </CardContent>
          </Card>

          <Card className="bg-card border-border shadow-lg">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-serif flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-yellow-400" /> Concerns
              </CardTitle>
            </CardHeader>
            <CardContent>
              {concerns.length > 0 ? (
                <ul className="space-y-2">
                  {concerns.map((c, i) => (
                    <li key={i} className="flex items-start gap-2 text-sm">
                      <AlertTriangle className="h-4 w-4 text-yellow-400 shrink-0 mt-0.5" />
                      <span>{c}</span>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sm text-muted-foreground">No concerns noted</p>}
            </CardContent>
          </Card>
        </div>

        {/* Detailed Feedback */}
        {report?.detailedFeedback && (
          <Card className="bg-card border-border shadow-lg">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-serif">Detailed Feedback</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-sm leading-relaxed">{renderMarkdown(report.detailedFeedback)}</div>
            </CardContent>
          </Card>
        )}

        {/* Recommendation Rationale */}
        {report?.recommendationRationale && (
          <Card className="bg-card border-border shadow-lg">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-serif">Recommendation Rationale</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-sm leading-relaxed">{renderMarkdown(report.recommendationRationale)}</div>
            </CardContent>
          </Card>
        )}

        {/* Actions */}
        <div className="flex items-center justify-between flex-wrap gap-4">
          <Button variant="outline" onClick={() => setScreen('dashboard')} className="border-border">
            <ArrowLeft className="h-4 w-4 mr-2" /> Back to Dashboard
          </Button>
          <Button onClick={handleExport} className="bg-[hsl(36,60%,31%)] hover:bg-[hsl(36,60%,36%)] text-[hsl(35,20%,95%)]">
            {copied ? <><CheckCircle className="h-4 w-4 mr-2" /> Copied!</> : <><Copy className="h-4 w-4 mr-2" /> Export Report</>}
          </Button>
        </div>
      </div>
    </div>
  )
}

// ─── Candidates Screen ────────────────────────────────────────────────────────

function CandidatesScreen({ sessions, setScreen, setActiveSession }: { sessions: InterviewSession[]; setScreen: (s: ScreenName) => void; setActiveSession: (s: InterviewSession) => void }) {
  const [searchQuery, setSearchQuery] = useState('')

  const candidates = sessions.filter(s =>
    s.candidateName.toLowerCase().includes(searchQuery.toLowerCase()) ||
    s.candidateEmail.toLowerCase().includes(searchQuery.toLowerCase())
  )

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-serif font-bold">Candidates</h1>
        <p className="text-muted-foreground text-sm mt-1 font-sans">View all interview candidates</p>
      </div>

      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input placeholder="Search candidates..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="pl-10 bg-card border-border" />
      </div>

      <Card className="bg-card border-border shadow-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-border bg-secondary">
                <th className="text-left px-4 py-3 text-xs font-sans font-medium text-muted-foreground">Candidate</th>
                <th className="text-left px-4 py-3 text-xs font-sans font-medium text-muted-foreground">Role</th>
                <th className="text-left px-4 py-3 text-xs font-sans font-medium text-muted-foreground">Status</th>
                <th className="text-left px-4 py-3 text-xs font-sans font-medium text-muted-foreground">Integrity</th>
                <th className="text-left px-4 py-3 text-xs font-sans font-medium text-muted-foreground">Date</th>
                <th className="text-left px-4 py-3 text-xs font-sans font-medium text-muted-foreground">Action</th>
              </tr>
            </thead>
            <tbody>
              {candidates.length === 0 ? (
                <tr><td colSpan={6} className="text-center py-8 text-sm text-muted-foreground">No candidates found</td></tr>
              ) : candidates.map(s => (
                <tr key={s.id} className="border-b border-border hover:bg-secondary/50 transition-colors">
                  <td className="px-4 py-3">
                    <div>
                      <p className="text-sm font-medium">{s.candidateName}</p>
                      <p className="text-xs text-muted-foreground">{s.candidateEmail}</p>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-sm">{s.jobRole}</td>
                  <td className="px-4 py-3"><Badge className={cn('text-xs', getStatusColor(s.status))}>{s.status}</Badge></td>
                  <td className="px-4 py-3">
                    {s.status !== 'pending' ? (
                      <span className={cn('text-sm font-medium', getIntegrityColor(s.integrityScore))}>{s.integrityScore}%</span>
                    ) : (
                      <span className="text-xs text-muted-foreground">N/A</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">{new Date(s.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</td>
                  <td className="px-4 py-3">
                    <Button variant="ghost" size="sm" onClick={() => { setActiveSession(s); setScreen('session-review') }}>
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}

// ─── Settings Screen ──────────────────────────────────────────────────────────

function SettingsScreen() {
  const [defaultSettings, setDefaultSettings] = useState({
    timeLimit: 45, numberOfQuestions: 5,
    faceDetection: 70, eyeTracking: 60, noiseTolerance: 50,
  })
  const [crawlUrl, setCrawlUrl] = useState('')
  const [crawlLoading, setCrawlLoading] = useState(false)
  const [crawlMessage, setCrawlMessage] = useState('')
  const [settingsSaved, setSettingsSaved] = useState(false)

  const handleCrawl = async () => {
    if (!crawlUrl.trim()) return
    setCrawlLoading(true)
    setCrawlMessage('')
    try {
      const result = await crawlWebsite(RAG_ID, crawlUrl.trim())
      if (result.success) {
        setCrawlMessage('Website crawled successfully')
        setCrawlUrl('')
      } else {
        setCrawlMessage(result.error || 'Failed to crawl website')
      }
    } catch {
      setCrawlMessage('Failed to crawl website')
    } finally {
      setCrawlLoading(false)
    }
  }

  const handleSaveSettings = () => {
    setSettingsSaved(true)
    setTimeout(() => setSettingsSaved(false), 2000)
  }

  return (
    <div className="p-6">
      <div className="max-w-3xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-serif font-bold">Settings</h1>
          <p className="text-muted-foreground text-sm mt-1 font-sans">Configure default interview and system settings</p>
        </div>

        <Tabs defaultValue="defaults">
          <TabsList className="bg-secondary">
            <TabsTrigger value="defaults">Default Settings</TabsTrigger>
            <TabsTrigger value="knowledge">Knowledge Base</TabsTrigger>
          </TabsList>

          <TabsContent value="defaults" className="space-y-6 mt-4">
            <Card className="bg-card border-border shadow-lg">
              <CardHeader className="pb-3"><CardTitle className="text-base font-serif">Default Interview Settings</CardTitle></CardHeader>
              <CardContent className="space-y-6">
                <div className="space-y-3">
                  <div className="flex justify-between">
                    <Label className="font-sans text-sm">Default Time Limit</Label>
                    <span className="text-sm text-[hsl(36,60%,31%)] font-medium">{defaultSettings.timeLimit} min</span>
                  </div>
                  <Slider value={[defaultSettings.timeLimit]} onValueChange={([v]) => setDefaultSettings(prev => ({ ...prev, timeLimit: v }))} min={15} max={90} step={5} />
                </div>
                <div className="space-y-3">
                  <div className="flex justify-between">
                    <Label className="font-sans text-sm">Default Question Count</Label>
                    <span className="text-sm text-[hsl(36,60%,31%)] font-medium">{defaultSettings.numberOfQuestions}</span>
                  </div>
                  <Slider value={[defaultSettings.numberOfQuestions]} onValueChange={([v]) => setDefaultSettings(prev => ({ ...prev, numberOfQuestions: v }))} min={3} max={15} step={1} />
                </div>
              </CardContent>
            </Card>

            <Card className="bg-card border-border shadow-lg">
              <CardHeader className="pb-3"><CardTitle className="text-base font-serif">Default Cheating Sensitivity</CardTitle></CardHeader>
              <CardContent className="space-y-6">
                <div className="space-y-3">
                  <div className="flex justify-between">
                    <Label className="font-sans text-sm flex items-center gap-2"><Camera className="h-4 w-4" /> Face Detection</Label>
                    <span className="text-sm text-muted-foreground">{defaultSettings.faceDetection}%</span>
                  </div>
                  <Slider value={[defaultSettings.faceDetection]} onValueChange={([v]) => setDefaultSettings(prev => ({ ...prev, faceDetection: v }))} min={0} max={100} step={5} />
                </div>
                <div className="space-y-3">
                  <div className="flex justify-between">
                    <Label className="font-sans text-sm flex items-center gap-2"><Eye className="h-4 w-4" /> Eye Tracking</Label>
                    <span className="text-sm text-muted-foreground">{defaultSettings.eyeTracking}%</span>
                  </div>
                  <Slider value={[defaultSettings.eyeTracking]} onValueChange={([v]) => setDefaultSettings(prev => ({ ...prev, eyeTracking: v }))} min={0} max={100} step={5} />
                </div>
                <div className="space-y-3">
                  <div className="flex justify-between">
                    <Label className="font-sans text-sm flex items-center gap-2"><Volume2 className="h-4 w-4" /> Noise Tolerance</Label>
                    <span className="text-sm text-muted-foreground">{defaultSettings.noiseTolerance}%</span>
                  </div>
                  <Slider value={[defaultSettings.noiseTolerance]} onValueChange={([v]) => setDefaultSettings(prev => ({ ...prev, noiseTolerance: v }))} min={0} max={100} step={5} />
                </div>
              </CardContent>
            </Card>

            <div className="flex justify-end">
              <Button onClick={handleSaveSettings} className="bg-[hsl(36,60%,31%)] hover:bg-[hsl(36,60%,36%)] text-[hsl(35,20%,95%)]">
                {settingsSaved ? <><CheckCircle className="h-4 w-4 mr-2" /> Saved</> : 'Save Settings'}
              </Button>
            </div>
          </TabsContent>

          <TabsContent value="knowledge" className="space-y-6 mt-4">
            <Card className="bg-card border-border shadow-lg">
              <CardHeader>
                <CardTitle className="text-base font-serif">Knowledge Base Management</CardTitle>
                <CardDescription className="font-sans">Upload documents to enhance the interview agent knowledge</CardDescription>
              </CardHeader>
              <CardContent>
                <KnowledgeBaseUpload ragId={RAG_ID} />
              </CardContent>
            </Card>

            <Card className="bg-card border-border shadow-lg">
              <CardHeader>
                <CardTitle className="text-base font-serif">Crawl Website</CardTitle>
                <CardDescription className="font-sans">Add website content to the knowledge base</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex gap-3">
                  <Input placeholder="https://example.com" value={crawlUrl} onChange={(e) => setCrawlUrl(e.target.value)} className="bg-secondary border-border flex-1" />
                  <Button onClick={handleCrawl} disabled={crawlLoading || !crawlUrl.trim()} className="bg-[hsl(36,60%,31%)] hover:bg-[hsl(36,60%,36%)] text-[hsl(35,20%,95%)]">
                    {crawlLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                  </Button>
                </div>
                {crawlMessage && <InlineAlert message={crawlMessage} type={crawlMessage.includes('success') ? 'success' : 'error'} onDismiss={() => setCrawlMessage('')} />}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  )
}

// ─── Main Page Component ──────────────────────────────────────────────────────

export default function Page() {
  const [currentScreen, setCurrentScreen] = useState<ScreenName>('dashboard')
  const [sessions, setSessions] = useState<InterviewSession[]>([])
  const [activeSession, setActiveSession] = useState<InterviewSession | null>(null)
  const [evaluationReport, setEvaluationReport] = useState<EvaluationReport | null>(null)
  const [sampleMode, setSampleMode] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [initialized, setInitialized] = useState(false)

  // Initialize with mock data
  useEffect(() => {
    if (!initialized) {
      setSessions(createMockSessions())
      setInitialized(true)
    }
  }, [initialized])

  const handleCreateSession = (session: InterviewSession) => {
    setSessions(prev => [session, ...prev])
  }

  const updateSession = useCallback((updated: InterviewSession) => {
    setSessions(prev => prev.map(s => s.id === updated.id ? updated : s))
    setActiveSession(updated)
  }, [])

  const handleSetScreen = (screen: ScreenName) => {
    setCurrentScreen(screen)
    setMobileMenuOpen(false)
  }

  const handleSetActiveSession = (session: InterviewSession) => {
    setActiveSession(session)
  }

  // Populate sample evaluation when toggling sample mode
  useEffect(() => {
    if (sampleMode && sessions.length > 0) {
      const completedSession = sessions.find(s => s.status === 'completed')
      if (completedSession && !completedSession.evaluationReport) {
        const updated = { ...completedSession, evaluationReport: SAMPLE_EVALUATION }
        setSessions(prev => prev.map(s => s.id === updated.id ? updated : s))
      }
    }
  }, [sampleMode, sessions])

  // Full-screen interview mode (no sidebar)
  if (currentScreen === 'interview' && activeSession) {
    return (
      <ErrorBoundary>
        <InterviewScreen session={activeSession} updateSession={updateSession} setScreen={handleSetScreen} />
      </ErrorBoundary>
    )
  }

  return (
    <ErrorBoundary>
      <div style={THEME_VARS} className="min-h-screen bg-background text-foreground flex">
        {/* Mobile menu button */}
        <button onClick={() => setMobileMenuOpen(!mobileMenuOpen)} className="fixed top-4 left-4 z-50 lg:hidden p-2 rounded-lg bg-card border border-border shadow-lg">
          <Menu className="h-5 w-5" />
        </button>

        {/* Sidebar - desktop */}
        <div className="hidden lg:block">
          <AppSidebar currentScreen={currentScreen} setScreen={handleSetScreen} collapsed={sidebarCollapsed} setCollapsed={setSidebarCollapsed} />
        </div>

        {/* Sidebar - mobile overlay */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-40 lg:hidden">
            <div className="absolute inset-0 bg-black/60" onClick={() => setMobileMenuOpen(false)} />
            <div className="relative z-50">
              <AppSidebar currentScreen={currentScreen} setScreen={handleSetScreen} collapsed={false} setCollapsed={() => {}} />
            </div>
          </div>
        )}

        {/* Main Content */}
        <div className="flex-1 overflow-y-auto min-h-screen">
          {/* Top Bar */}
          <div className="sticky top-0 z-30 bg-background/80 backdrop-blur-lg border-b border-border px-6 py-3 flex items-center justify-between">
            <div className="lg:hidden w-10" />
            <div className="flex-1" />
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2">
                <Label className="text-xs text-muted-foreground font-sans">Sample Data</Label>
                <Switch checked={sampleMode} onCheckedChange={setSampleMode} />
              </div>
            </div>
          </div>

          {/* Screen Content */}
          <div>
            {currentScreen === 'dashboard' && (
              <DashboardScreen sessions={sessions} setScreen={handleSetScreen} setActiveSession={handleSetActiveSession} sampleMode={sampleMode} />
            )}
            {currentScreen === 'create-session' && (
              <CreateSessionScreen onCreateSession={handleCreateSession} setScreen={handleSetScreen} />
            )}
            {currentScreen === 'session-review' && activeSession && (
              <SessionReviewScreen session={activeSession} updateSession={updateSession} setScreen={handleSetScreen} setEvaluationReport={setEvaluationReport} />
            )}
            {currentScreen === 'evaluation-report' && activeSession && (evaluationReport || activeSession.evaluationReport) && (
              <EvaluationReportScreen session={activeSession} report={evaluationReport || activeSession.evaluationReport as EvaluationReport} setScreen={handleSetScreen} />
            )}
            {currentScreen === 'candidates' && (
              <CandidatesScreen sessions={sessions} setScreen={handleSetScreen} setActiveSession={handleSetActiveSession} />
            )}
            {currentScreen === 'settings' && (
              <SettingsScreen />
            )}
            {currentScreen === 'session-review' && !activeSession && (
              <div className="p-6 text-center">
                <p className="text-muted-foreground">No session selected.</p>
                <Button variant="outline" onClick={() => handleSetScreen('dashboard')} className="mt-4 border-border">Back to Dashboard</Button>
              </div>
            )}
          </div>
        </div>
      </div>
    </ErrorBoundary>
  )
}
