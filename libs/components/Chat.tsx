import React, { useCallback, useEffect, useRef, useState } from 'react';
import SendIcon from '@mui/icons-material/Send';
import CloseIcon from '@mui/icons-material/Close';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import { useRouter } from 'next/router';
import { useReactiveVar } from '@apollo/client';
import { userVar } from '../../apollo/store';
import { Member } from '../types/member/member';
import { guideReply, MAX_GUIDE_TEXT } from '../assistant/guide';

interface MessagePayload {
  event: string;
  text: string;
  memberData: Member | null;
}

const AI_MEMBER = {
  _id: 'veloura-ai',
  memberNick: 'Veloura Guide',
  memberImage: '/img/icons/ai.png',
} as Partial<Member> as Member;

export default function Chat() {
  const chatBodyRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const [messagesList, setMessagesList] = useState<MessagePayload[]>([
    { event: 'message', text: 'Welcome to Veloura. This fixed shopping guide can help you find products, sizing, care tips, and order information. No live AI calls.', memberData: AI_MEMBER },
  ]);
  const textInput = useRef<HTMLInputElement>(null);
  const [messageInput, setMessageInput] = useState('');
  const [open, setOpen] = useState(false);
  const [openButton, setOpenButton] = useState(false);
  const streaming = false;
  const [unread, setUnread] = useState(0);
  const router = useRouter();
  const user = useReactiveVar(userVar);

  // Auto-scroll to bottom whenever messages update
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messagesList]);

  // Show FAB 600ms after any navigation (not just initial mount)
  useEffect(() => {
    const t = setTimeout(() => setOpenButton(true), 600);
    return () => clearTimeout(t);
  }, [router.pathname]);
  useEffect(() => { if (!open && messagesList.length > 1) setUnread((n) => n + 1); }, [messagesList]);
  useEffect(() => { if (open) setUnread(0); }, [open]);

  const getInputMessageHandler = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setMessageInput(e.target.value);
  }, []);

  const getKeyHandler = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') onClickHandler();
  };

  const onClickHandler = () => {
    const text = messageInput.trim().slice(0, MAX_GUIDE_TEXT);
    if (!text) return;
    setMessagesList((previous) => [
      ...previous.slice(-20),
      { event: 'message', text, memberData: user as Member },
      { event: 'message', text: guideReply(text), memberData: AI_MEMBER },
    ]);
    setMessageInput('');
  };

  return (
    <div className="vl-chat">
      {/* FAB trigger */}
      {openButton && (
        <button
          className={`vl-chat__fab ${open ? 'vl-chat__fab--active' : ''}`}
          onClick={() => setOpen((p) => !p)}
          aria-label={open ? 'Close chat' : 'Open chat'}
        >
          {open ? (
            <CloseIcon style={{ fontSize: 22, color: '#fff' }} />
          ) : (
            <>
              <AutoAwesomeIcon style={{ fontSize: 22, color: '#d4af37' }} />
              {unread > 0 && <span className="vl-chat__badge">{unread}</span>}
            </>
          )}
        </button>
      )}

      {/* Chat panel */}
      <div className={`vl-chat__panel ${open ? 'vl-chat__panel--open' : ''}`} role="dialog" aria-modal="true" aria-label="Veloura Shopping Guide" aria-hidden={!open}>
        {/* Header */}
        <div className="vl-chat__header">
          <div className="vl-chat__header-icon">
            <AutoAwesomeIcon style={{ fontSize: 18, color: '#d4af37' }} />
          </div>
          <div className="vl-chat__header-text">
            <span className="vl-chat__header-title">Veloura Shopping Guide</span>
            <span className="vl-chat__header-sub">
              <span className="vl-chat__online-dot" /> Fixed guide · No live AI
            </span>
          </div>
          <button className="vl-chat__header-close" onClick={() => setOpen(false)} aria-label="Close">
            <CloseIcon style={{ fontSize: 18 }} />
          </button>
        </div>

        {/* Messages */}
        <div className="vl-chat__body" ref={chatBodyRef}>
          <div className="vl-chat__messages" aria-live="polite" aria-label="Chat messages">
            {messagesList.map((msg, i) => {
              const isUser = msg.memberData?._id === user?._id;
              const isAI   = msg.memberData?._id === AI_MEMBER._id;
              const isStreaming = isAI && streaming && i === messagesList.length - 1;

              return (
                <div key={i} className={`vl-chat__row ${isUser ? 'vl-chat__row--user' : 'vl-chat__row--ai'}`}>
                  {isAI && (
                    <div className="vl-chat__avatar">
                      <AutoAwesomeIcon style={{ fontSize: 14, color: '#d4af37' }} />
                    </div>
                  )}
                  <div className={`vl-chat__bubble ${isUser ? 'vl-chat__bubble--user' : 'vl-chat__bubble--ai'} ${isStreaming && !msg.text ? 'vl-chat__bubble--typing' : ''}`}>
                    {isStreaming && !msg.text ? (
                      <span className="vl-chat__dots">
                        <span /><span /><span />
                      </span>
                    ) : (
                      msg.text || '…'
                    )}
                  </div>
                </div>
              );
            })}
            <div ref={messagesEndRef} />
          </div>
        </div>

        {/* Input */}
        <div className="vl-chat__footer">
          <input
            ref={textInput}
            className="vl-chat__input"
            type="text"
            placeholder={streaming ? 'Generating…' : 'Ask about jewelry, sizing, care…'}
            value={messageInput}
            onChange={getInputMessageHandler}
            onKeyDown={getKeyHandler}
            disabled={!open || streaming}
            autoComplete="off" maxLength={MAX_GUIDE_TEXT}
          />
          <button className="vl-chat__send" onClick={onClickHandler} disabled={streaming || !messageInput.trim()} aria-label="Send">
            <SendIcon style={{ fontSize: 18 }} />
          </button>
        </div>
      </div>
    </div>
  );
}
