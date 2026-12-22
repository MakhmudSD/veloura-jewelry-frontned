import { Alert, Box, Button, Container, Stack, TextField, Typography } from '@mui/material';
import { useRef, useState, type FormEvent } from 'react';
import { useMutation, useReactiveVar } from '@apollo/client';
import Link from 'next/link';
import { CREATE_CONTACT } from '../../../apollo/user/mutation';
import { userVar } from '../../../apollo/store';
import { CreateContactInput } from '../../types/contact/contact';

const empty: CreateContactInput = { name: '', email: '', subject: '', message: '' };
const limits = { name: 100, email: 254, subject: 200, message: 4000 };

const ContactPage = () => {
  const user = useReactiveVar(userVar);
  const [formData, setFormData] = useState<CreateContactInput>(empty);
  const [status, setStatus] = useState<'sent' | 'invalid' | 'unknown' | null>(null);
  const busy = useRef(false);
  const [createContact, { loading }] = useMutation(CREATE_CONTACT, { context: { silentErrors: true } });
  const allowed = !!user?._id && ['USER', 'STORE'].includes(user.memberType);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!allowed || busy.current) return;
    const input = {name: formData.name.trim(), email: formData.email.trim(), subject: formData.subject.trim(), message: formData.message.trim()};
    if (Object.entries(input).some(([key, value]) => !value || value.length > limits[key as keyof typeof limits]) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email)) {
      setStatus('invalid'); return;
    }
    busy.current = true;
    setStatus(null);
    try {
      const result = await createContact({ variables: { createContactInput: input } });
      if (typeof result.data?.createContact?._id !== 'string') throw new Error('No confirmed inquiry receipt');
      setFormData(empty);
      setStatus('sent');
    } catch {
      setStatus('unknown');
    } finally { busy.current = false; }
  };

  return (
    <Box sx={{ backgroundColor: '#faf8f5', py: {xs: 3, md: 6} }}>
      <Container maxWidth="sm">
        <Typography variant="h5" fontWeight="bold" sx={{ mb: 2, textAlign: 'center' }}>Contact Veloura</Typography>
        {!allowed ? <Alert severity="info">Sign in with a customer or store account to send an in-app inquiry. <Link href="/account/join">Sign in</Link></Alert> : (
          <Stack component="form" spacing={2} onSubmit={handleSubmit}>
            <Typography>Send an inquiry through Veloura. Do not include card details, passwords or sensitive information.</Typography>
            <TextField required name="name" label="Your Name" fullWidth value={formData.name} inputProps={{maxLength: limits.name}} onChange={event => setFormData(prev => ({...prev, name: event.target.value}))} />
            <TextField required name="email" label="Your Email" type="email" fullWidth value={formData.email} inputProps={{maxLength: limits.email}} onChange={event => setFormData(prev => ({...prev, email: event.target.value}))} />
            <TextField required name="subject" label="Subject" fullWidth value={formData.subject} inputProps={{maxLength: limits.subject}} onChange={event => setFormData(prev => ({...prev, subject: event.target.value}))} />
            <TextField required name="message" label="Message" multiline minRows={4} fullWidth value={formData.message} inputProps={{maxLength: limits.message}} onChange={event => setFormData(prev => ({...prev, message: event.target.value}))} />
            {status === 'sent' && <Alert severity="success">Your inquiry was recorded.</Alert>}
            {status === 'invalid' && <Alert severity="warning">Complete all fields with a valid email address.</Alert>}
            {status === 'unknown' && <Alert severity="warning">Unable to confirm your inquiry was recorded. Your message was kept. Please check before trying again.</Alert>}
            <Button type="submit" variant="contained" disabled={loading}>{loading ? 'Sending…' : 'Send inquiry'}</Button>
          </Stack>
        )}
      </Container>
    </Box>
  );
};

export default ContactPage;
