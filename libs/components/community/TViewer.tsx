import React, { useEffect, useState } from 'react';
import '@toast-ui/editor/dist/toastui-editor.css';
import { Box, Stack, CircularProgress } from '@mui/material';
import dynamic from 'next/dynamic';
import SafeHtml, { sanitizePublicHtml, handleRichMediaError } from '../common/SafeHtml';
import type { ViewerProps } from '@toast-ui/react-editor';

const Viewer = dynamic<ViewerProps>(
  () =>
    import('@toast-ui/react-editor').then((mod) => mod.Viewer as React.ComponentType<ViewerProps>),
  {
    ssr: false,
    loading: () => <CircularProgress />,
  }
);


const isHTML = (content: string): boolean => {
  const pattern = /<\/?[a-z][\s\S]*>/i;
  return pattern.test(content);
};

const TViewer = ({ markdown }: { markdown: string }) => {
  const [editorLoaded, setEditorLoaded] = useState(false);

  useEffect(() => {
    setEditorLoaded(!!markdown);
  }, [markdown]);

  return (
    <Stack sx={{ background: 'white', mt: '30px', borderRadius: '10px' }}>
      <Box component="div" sx={{ m: '40px' }} onErrorCapture={handleRichMediaError}>
        {editorLoaded ? (
          isHTML(markdown) ? (
            <SafeHtml html={markdown} />
          ) : (
            <Viewer
              initialValue={markdown}
              customHTMLSanitizer={sanitizePublicHtml}
              usageStatistics={false}
            />
          )
        ) : (
          <CircularProgress />
        )}
      </Box>
    </Stack>
  );
};

export default TViewer;
