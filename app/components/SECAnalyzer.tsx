'use client';

import React, { useState, useRef, useEffect } from 'react';
import { marked } from 'marked';

interface ApiInfo {
  supported_companies: string[];
  filing_types: string[];
  time_period: string;
}

interface StreamData {
  content?: string;
  done?: boolean;
  error?: string;
}

export default function SECAnalyzer() {
  const [query, setQuery] = useState<string>('');
  const [response, setResponse] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [info, setInfo] = useState<ApiInfo | null>(null);
  const [showCompanies, setShowCompanies] = useState<boolean>(false);
  const eventSourceRef = useRef<EventSource | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    marked.setOptions({
      breaks: true,
      gfm: true,
    });
  }, []);

  useEffect(() => {
    fetchInfo();
  }, []);

  const fetchInfo = async (): Promise<void> => {
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/info`);
      const data: ApiInfo = await res.json();
      setInfo(data);
    } catch (error) {
      console.error('Failed to fetch API info:', error);
    }
  };

  const getRenderedMarkdown = (markdown: string): string => {
    if (!markdown) return '';
    return marked.parse(markdown) as string;
  };

  const handleSubmit = async (e: any): Promise<void> => {
    e.preventDefault();
    if (!query.trim()) return;

    setLoading(true);
    setResponse('');

    if (eventSourceRef.current) eventSourceRef.current.close();
    if (abortControllerRef.current) abortControllerRef.current.abort();

    abortControllerRef.current = new AbortController();

    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/query`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'text/event-stream',
          'Cache-Control': 'no-cache',
        },
        body: JSON.stringify({ query }),
        signal: abortControllerRef.current.signal,
      });

      if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
      if (!response.body) throw new Error('ReadableStream not supported');

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          const chunk = decoder.decode(value, { stream: true });
          buffer += chunk;
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';

          for (const line of lines) {
            if (line.startsWith('data: ')) {
              try {
                const dataStr = line.slice(6).trim();
                if (dataStr === '[DONE]') {
                  setLoading(false);
                  return;
                }

                const data: StreamData = JSON.parse(dataStr);
                if (data.done) {
                  setLoading(false);
                  return;
                }
                if (data.error) {
                  setResponse(prev => prev + `\n\nError: ${data.error}`);
                  setLoading(false);
                  return;
                }
                if (data.content) {
                  setResponse(prev => prev + data.content);
                }
              } catch (parseError) {
                console.error('Error parsing SSE data:', parseError, 'Raw line:', line);
              }
            }
          }
        }
      } finally {
        reader.releaseLock();
      }
    } catch (error: any) {
      console.error('Streaming error:', error);
      if (error.name !== 'AbortError') {
        setResponse('Sorry, there was an error processing your request. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  const exampleQueries: string[] = [
    "What are JPMorgan's key financial highlights?",
    "Tell me about Meta's recent quarterly results",
    "Compare Apple's revenue growth over the last 3 quarters",
    "What are Microsoft's main business segments and their performance?",
    "Show me Google's recent acquisitions and strategic investments"
  ];

  const handleExampleClick = (example: string): void => {
    setQuery(example);
  };

  return (
    <div className="min-h-screen bg-white">
      <div className="max-w-4xl mx-auto px-4 py-8">
        {/* Header */}
        <div className="text-center mb-10 p-8 bg-white">
          <h1 className="text-6xl font-black text-black mb-6 uppercase tracking-tight">
            🏛️ SEC FILING ANALYZER
          </h1>
          <p className="text-black text-xl font-bold uppercase tracking-wide">
            GET AI-POWERED INSIGHTS FROM SEC FILINGS IN SECONDS
          </p>
          <p className="text-black text-xl font-bold uppercase tracking-wide">
            SUPPORTS 10K, 10Q and 8K filings from SNP 100 companies
          </p>
        </div>

        {/* Chat Interface */}
        <div className="bg-white border-2 border-black mb-8">
          <div className="p-6 bg-white border-b-2 border-black">
            <h2 className="text-2xl font-black text-black uppercase tracking-wide">ASK A QUESTION</h2>
          </div>
          
          <div className="p-6 bg-white">
            <div className="flex space-x-4">
              <textarea
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="E.g., 'What was Apple's revenue in Q1 2024?'"
                className="flex-1 p-4 text-black bg-white border-2 border-black font-bold placeholder-gray-600 focus:outline-none resize-none"
                rows={3}
                disabled={loading}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSubmit(e);
                  }
                }}
              />
              <button
                onClick={handleSubmit}
                disabled={loading || !query.trim()}
                className="px-8 py-4 bg-black text-white font-black text-lg uppercase tracking-wide hover:bg-gray-800 disabled:bg-gray-400 disabled:cursor-not-allowed border-2 border-black"
              >
                {loading ? (
                  <div className="flex items-center space-x-2">
                    <div className="w-6 h-6 border-2 border-white border-t-transparent animate-spin"></div>
                    <span>LOADING</span>
                  </div>
                ) : (
                  <span>SEND</span>
                )}
              </button>
            </div>
          </div>

          {/* Response */}
          {(response || loading) && (
            <div className="bg-white text-black p-6 border-t-2 border-black">
              {loading && !response && (
                <div className="flex items-center space-x-4 text-black">
                  <div className="w-8 h-8 border-2 border-black border-t-transparent animate-spin"></div>
                  <span className="text-lg font-bold uppercase tracking-wide">ANALYZING SEC FILINGS...</span>
                </div>
              )}
              {response && (
                <div className="bg-white p-6 border-2 border-black min-h-[400px]">
                  <div
                    className="bg-white prose prose-lg max-w-none text-black font-medium"
                    style={{
                      color: 'black',
                      fontWeight: '500',
                    }}
                    dangerouslySetInnerHTML={{
                      __html: getRenderedMarkdown(response) + (loading ? '<span class="animate-pulse text-black ml-1 font-black text-2xl">|</span>' : '')
                    }}
                  />
                </div>
              )}
            </div>
          )}
        </div>

        {/* Example Queries */}
        <div className="bg-white border-2 border-black mb-8">
          <div className="p-6 bg-white border-b-2 border-black">
            <h2 className="text-2xl font-black text-black uppercase tracking-wide">EXAMPLE QUESTIONS</h2>
          </div>
          <div className="p-6 grid gap-4 bg-white">
            {exampleQueries.map((example, index) => (
              <button
                key={index}
                onClick={() => handleExampleClick(example)}
                className="text-left p-4 bg-blue-50 hover:bg-blue-100 border-2 border-blue-600 hover:border-blue-800 font-bold text-blue-700 hover:text-blue-900 uppercase tracking-wide transition-all duration-200"
                disabled={loading}
              >
                {example}
              </button>
            ))}
          </div>
        </div>

        {/* Company Info Card */}
        {info && (
          <div className="bg-white border-2 border-black">
            <div
              className="p-6 bg-white border-b-2 border-black flex justify-between items-center cursor-pointer hover:bg-gray-100"
              onClick={() => setShowCompanies(!showCompanies)}
            >
              <h2 className="text-2xl font-black text-black uppercase tracking-wide">SUPPORTED COMPANIES</h2>
              <span className="text-xl font-black text-black uppercase tracking-wide">{showCompanies ? "HIDE" : "SHOW"}</span>
            </div>
            {showCompanies && (
              <div className="p-6 bg-white">
                <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
                  {info.supported_companies.map((company) => (
                    <div 
                      key={company}
                      className="bg-white border-2 border-black px-4 py-2 text-center font-black text-black uppercase tracking-wide text-sm"
                    >
                      {company}
                    </div>
                  ))}
                </div>
                <div className="mt-6 text-sm text-black font-bold uppercase tracking-wide border-t-2 border-black pt-4">
                  <span className="font-black">FILING TYPES:</span> {info.filing_types.join(', ')} | 
                  <span className="font-black"> TIME PERIOD:</span> {info.time_period}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Footer */}
        <div className="text-center mt-10 p-6 bg-white">
          <p className="text-black font-black text-lg uppercase tracking-wide">MADE WITH ❤️ BY NISHANT</p>
          <p className="text-black font-bold text-sm tracking-wide mt-2">MESSAGE nishant19072003@gmail.com FOR FEEDBACK AND SUPPORT</p>
        </div>
      </div>
    </div>
  );
}