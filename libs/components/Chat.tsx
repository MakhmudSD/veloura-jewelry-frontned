// libs/components/Chat.tsx
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Avatar, Box, Stack } from '@mui/material';
import SendIcon from '@mui/icons-material/Send';
import CloseFullscreenIcon from '@mui/icons-material/CloseFullscreen';
import MarkChatUnreadIcon from '@mui/icons-material/MarkChatUnread';
import { useRouter } from 'next/router';
import ScrollableFeed from 'react-scrollable-feed';
import { RippleBadge } from '../../scss/MaterialTheme/styled';
import { useReactiveVar } from '@apollo/client';
import { userVar } from '../../apollo/store';
import { Member } from '../types/member/member';
import { guideReply, MAX_GUIDE_TEXT } from '../assistant/guide';
import { Messages, REACT_APP_API_URL } from '../config';
import { sweetErrorAlert } from '../sweetAlert';

interface MessagePayload {
  event: string;
  text: string;
  memberData: Member | null;
}

// Keep it minimal; assert as Partial to avoid filling all Member fields
const AI_MEMBER = {
  _id: 'veloura-ai',
  memberNick: 'Veloura Guide',
  memberFullName: 'Veloura Shopping Guide',
  memberImage: '/img/icons/ai.png',
} as Partial<Member> as Member;

const Chat = () => {
  const chatContentRef = useRef<HTMLDivElement>(null);
  const [messagesList, setMessagesList] = useState<MessagePayload[]>([
    { event: 'message', text: 'Welcome to Veloura. This is a fixed shopping guide, not live AI. Ask about products, sizing, care, or orders.', memberData: AI_MEMBER },
  ]);
  const [onlineUsers, setOnlineUsers] = useState<number>(1); // AI online
  const textInput = useRef<HTMLInputElement>(null);
  const [messageInput, setMessageInput] = useState<string>('');
  const [open, setOpen] = useState(false);
  const [openButton, setOpenButton] = useState(false);
  const streaming = false;
  const router = useRouter();
  const user = useReactiveVar(userVar);

  /** LIFECYCLES **/
  useEffect(() => {
    const timeoutId = setTimeout(() => setOpenButton(true), 100);
    return () => clearTimeout(timeoutId);
  }, []);

  useEffect(() => {
    setOpenButton(false);
  }, [router.pathname]);

  /** HANDLERS **/
  const handleOpenChat = () => setOpen((prev) => !prev);

  const getInputMessageHandler = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setMessageInput(e.target.value);
  }, []);

  const getKeyHandler = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') onClickHandler();
  };

  const onClickHandler = () => {
    const text = messageInput.trim().slice(0, MAX_GUIDE_TEXT);
    if (!text) return;
    setMessagesList((previous) => [...previous.slice(-20),
      { event: 'message', text, memberData: user as Member },
      { event: 'message', text: guideReply(text), memberData: AI_MEMBER },
    ]);
    setMessageInput('');
  };

  /** RENDER **/
  return (
    <Stack className="chatting" >
      {openButton ? (
        <button
          className="chat-button"
          onClick={handleOpenChat}
          aria-label={open ? 'Close chat' : 'Open chat'}
          title={open ? 'Close chat' : 'Open chat'}
        >
          {open ? (
            <CloseFullscreenIcon />
          ) : (
            <img src="/img/icons/chat-icon.png" alt="Chat" className="chat-icon-img" style={{ width: '82px', height: '102px' }} />	
          )}
        </button>
      ) : null}

      <Stack className={`chat-frame ${open ? 'open' : ''}`}>
        <Box className={'chat-top'} component={'div'}>
          <div style={{ fontFamily: 'Playfair Display, serif' }}>Veloura Shopping Guide · No live AI</div>
          <RippleBadge style={{ margin: '-10px 0 0 2px' }} badgeContent={onlineUsers} />
        </Box>

        <Box className={'chat-content'} id="chat-content" ref={chatContentRef} component={'div'}>
          <ScrollableFeed>
            <Stack className={'chat-main'}>
              <Box flexDirection={'row'} style={{ display: 'flex' }} sx={{ m: '10px 0px' }} component={'div'}>
                <div className={'welcome'}>Welcome to Live chat!</div>
              </Box>

              {messagesList?.map((ele: MessagePayload, index) => {
                const { text, memberData } = ele;
                const memberImage = "/img/icons/ai.png"; // Default AI image

                const isMe = memberData?._id === user?._id;
                const isAI = memberData?._id === AI_MEMBER._id;

                return isMe ? (
                  <Box
                    key={index}
                    component={'div'}
                    flexDirection={'row'}
                    style={{ display: 'flex' }}
                    alignItems={'flex-end'}
                    justifyContent={'flex-end'}
                    sx={{ m: '10px 0px' }}
                  >
                    <div className={'msg-right'}>{text}</div>
                  </Box>
                ) : (
                  <Box
                    key={index}
                    flexDirection={'row'}
                    style={{ display: 'flex' }}
                    sx={{ m: '10px 0px' }}
                    component={'div'}
                  >
                    <Avatar alt={memberData?.memberNick || 'User'} src={memberImage} />
                    <div
                      className={`msg-left ${
                        isAI && streaming && index === messagesList.length - 1 ? 'typing' : ''
                      }`}
                    >
                      {text || '…'}
                    </div>
                  </Box>
                );
              })}
            </Stack>
          </ScrollableFeed>
        </Box>

        <Box className={'chat-bott'} component={'div'}>
          <input maxLength={MAX_GUIDE_TEXT}
            ref={textInput}
            autoFocus={true}
            disabled={!open || streaming}
            placeholder={streaming ? 'Generating…' : 'Type message'}
            type={'text'}
            name={'message'}
            className={'msg-input'}
            value={messageInput}
            onChange={getInputMessageHandler}
            onKeyDown={getKeyHandler}
          />
          <button className={'send-msg-btn'} onClick={onClickHandler} disabled={streaming}>
            <SendIcon style={{ color: '#fff' }} />
          </button>
        </Box>
      </Stack>
    </Stack>
  );
};

export default Chat;
