import React from 'react';
import { NextPage } from 'next';
import { useRouter } from 'next/router';
import { Alert, Box, Button, Stack, Typography } from '@mui/material';
import useDeviceDetect from '../../libs/hooks/useDeviceDetect';
import withLayoutBasic from '../../libs/components/layout/LayoutBasic';
import Notice from '../../libs/components/cs/Notice';
import Faq from '../../libs/components/cs/Faq';
import { serverSideTranslations } from 'next-i18next/serverSideTranslations';
import Contact from '../../libs/components/cs/Contact';

export const getStaticProps = async ({ locale }: any) => ({
	props: {
		...(await serverSideTranslations(locale, ['common'])),
	},
});

const CS: NextPage = () => {
	const device = useDeviceDetect();
	const router = useRouter();
	const tab = ['notice','faq','contact'].includes(String(router.query.tab)) ? String(router.query.tab) : 'notice';

	/** HANDLERS **/
	const changeTabHandler = (tab: string) => {
		router.push(
			{
				pathname: '/cs',
				query: { tab: tab },
			},
			undefined,
			{ scroll: false },
		);
	};

	if (device === 'mobile') {
		return <Stack sx={{p: 2, gap: 2}}>
			<Typography variant="h5">Veloura Support</Typography>
			<Stack direction="row" flexWrap="wrap" gap={1}>
              {([['notice','Notice'],['faq','FAQ'],['contact','Contact us']]).map(([key,label]) => <Button key={key} variant={tab === key ? 'contained' : 'outlined'} aria-pressed={tab === key} onClick={() => changeTabHandler(key)}>{label}</Button>)}
            </Stack>
            {tab === 'notice' && <Notice />}
            {tab === 'faq' && <Faq />}
            {tab === 'contact' && <Contact />}
		</Stack>;
	}

	return (
		<Stack className={'cs-page'}>
			<Stack className={'container'}>
				{/* Top Info Section */}
				<Box component={'div'} className={'cs-main-info'}>
					<Box component={'div'} className={'info'}>
						<span>Veloura Support</span>
						<p>Notices, frequently asked questions and in-app inquiries.</p>
					</Box>
					<Box component={'div'} className={'btns'}>
						<div className={tab === 'notice' ? 'active' : ''} onClick={() => changeTabHandler('notice')}>
							Notice
						</div>
						<div className={tab === 'faq' ? 'active' : ''} onClick={() => changeTabHandler('faq')}>
							FAQ
						</div>
						<div className={tab === 'contact' ? 'active' : ''} onClick={() => changeTabHandler('contact')}>
							Contact Us
						</div>
					</Box>
				</Box>

				{/* Dynamic Content Section */}
				<Box component={'div'} className={'cs-content'}>
					{tab === 'notice' && <Notice />}
					{tab === 'faq' && <Faq />}
					{tab === 'contact' && <Contact />}
				</Box>
			</Stack>
		</Stack>
	);
};

export default withLayoutBasic(CS);
