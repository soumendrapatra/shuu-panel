/**
 * Console panel — real-time terminal WebSocket component.
 */

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Trash2, WifiOff, Wifi, ChevronDown } from 'lucide-react';
import { format } from 'date-fns';

interface ConsoleLine {
  type: 'stdout' | 'stderr' | 'info';
  data: string;
  timestamp: string;
}

interface ConsolePanelProps {
  serverId: string;
  serverStatus: string;
}

export function ConsolePanel({ serverId, serverStatus }: ConsolePanelProps) {
  const [lines, setLines] = useState<ConsoleLine[]>([]);
  const [connected, setConnected] = useState(false);
  const [input, setInput] = useState('');
  const [autoScroll, setAutoScroll] = useState(true);
  const wsRef = useRef<WebSocket | null>(null);
  const outputRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const addLine = useCallback((type: ConsoleLine['type'], data: string, timestamp?: string) => {
    setLines((prev) => {
      const newLine: ConsoleLine = {
        type,
        data,
        timestamp: timestamp || new Date().toISOString(),
      };
      // Keep last 2000 lines
      const next = [...prev, newLine];
      return next.length > 2000 ? next.slice(next.length - 2000) : next;
    });
  }, []);

  const connect = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) return;

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = window.location.host;
    const ws = new WebSocket(`${proto}//${host}/ws/servers/${serverId}/console`);
    wsRef.current = ws;

    ws.onopen = () => {
      setConnected(true);
      addLine('info', '[panel] Connected to server console', new Date().toISOString());
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === 'stdout' || msg.type === 'stderr') {
          addLine(msg.type, msg.data, msg.timestamp);
        } else if (msg.type === 'status') {
          const exitInfo = msg.exitCode != null ? ` (exit ${msg.exitCode})` : '';
          const sigInfo = msg.signal ? ` [${msg.signal}]` : '';
          addLine('info', `[panel] Server ${msg.status}${exitInfo}${sigInfo}`, new Date().toISOString());
        } else if (msg.type === 'error') {
          addLine('stderr', `[panel] Error: ${msg.message}`, new Date().toISOString());
        }
      } catch {
        // Ignore malformed
      }
    };

    ws.onclose = () => {
      setConnected(false);
      addLine('info', '[panel] Disconnected from console', new Date().toISOString());
    };

    ws.onerror = () => {
      setConnected(false);
    };
  }, [serverId, addLine]);

  const disconnect = useCallback(() => {
    wsRef.current?.close();
    wsRef.current = null;
    setConnected(false);
  }, []);

  useEffect(() => {
    connect();
    return () => disconnect();
  }, [connect, disconnect]);

  // Auto-scroll
  useEffect(() => {
    if (autoScroll && outputRef.current) {
      outputRef.current.scrollTop = outputRef.current.scrollHeight;
    }
  }, [lines, autoScroll]);

  const handleScroll = () => {
    if (!outputRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = outputRef.current;
    setAutoScroll(scrollHeight - scrollTop - clientHeight < 40);
  };

  const sendInput = () => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN || !input) return;
    wsRef.current.send(JSON.stringify({ type: 'stdin', data: input + '\n' }));
    setInput('');
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') sendInput();
  };

  const clearConsole = () => setLines([]);

  const scrollToBottom = () => {
    if (outputRef.current) outputRef.current.scrollTop = outputRef.current.scrollHeight;
    setAutoScroll(true);
  };

  return (
    <div className="console-wrapper">
      {/* Toolbar */}
      <div className="console-toolbar">
        <div className="flex items-center gap-3">
          <div className="flex gap-2" style={{ marginRight: 4 }}>
            <div className="console-dot" style={{ background: '#ff5f57' }} />
            <div className="console-dot" style={{ background: '#ffbd2e' }} />
            <div className="console-dot" style={{ background: '#28c840' }} />
          </div>
          <span style={{ fontSize: 12, color: 'var(--color-text-3)', fontFamily: 'var(--font-mono)' }}>
            server console
          </span>
        </div>

        <div className="console-status">
          {connected ? (
            <><Wifi size={12} style={{ color: 'var(--color-success)' }} /><span style={{ color: 'var(--color-success)' }}>Connected</span></>
          ) : (
            <><WifiOff size={12} style={{ color: 'var(--color-stopped)' }} /><span style={{ color: 'var(--color-stopped)' }}>Disconnected</span></>
          )}

          {!connected && (
            <button className="btn btn-ghost btn-sm" onClick={connect} style={{ fontSize: 11 }}>
              Reconnect
            </button>
          )}

          {!autoScroll && (
            <button className="btn btn-ghost btn-sm" onClick={scrollToBottom} style={{ fontSize: 11 }}>
              <ChevronDown size={12} /> Scroll to bottom
            </button>
          )}

          <button
            className="btn btn-ghost btn-sm"
            onClick={clearConsole}
            title="Clear console"
            style={{ padding: '3px 6px' }}
          >
            <Trash2 size={13} />
          </button>
        </div>
      </div>

      {/* Output */}
      <div
        id="console-output"
        className="console-output"
        ref={outputRef}
        onScroll={handleScroll}
        onClick={() => inputRef.current?.focus()}
      >
        {lines.length === 0 && (
          <div style={{ color: 'var(--color-text-3)', fontStyle: 'italic', fontSize: 12 }}>
            {serverStatus === 'RUNNING'
              ? 'Waiting for output...'
              : 'Server is not running. Start it to see output here.'}
          </div>
        )}
        {lines.map((line, i) => (
          <div key={i} className="console-line">
            <span className="console-timestamp">
              {format(new Date(line.timestamp), 'HH:mm:ss')}
            </span>
            <span className={`console-text ${line.type === 'stderr' ? 'stderr' : line.type === 'info' ? 'info' : ''}`}>
              {line.data}
            </span>
          </div>
        ))}
      </div>

      {/* Input */}
      <div className="console-input-row">
        <span className="console-prompt">
          {serverStatus === 'RUNNING' ? '>' : '#'}
        </span>
        <input
          id="console-input"
          ref={inputRef}
          className="console-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={serverStatus === 'RUNNING' ? 'Type a command...' : 'Server is not running'}
          disabled={!connected || serverStatus !== 'RUNNING'}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
        />
        <button
          className="btn btn-ghost btn-sm"
          onClick={sendInput}
          disabled={!connected || serverStatus !== 'RUNNING' || !input}
          style={{ fontSize: 11 }}
        >
          Send ↵
        </button>
      </div>
    </div>
  );
}
