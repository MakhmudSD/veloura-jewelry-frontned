import FacebookOutlinedIcon from '@mui/icons-material/FacebookOutlined';
import InstagramIcon from '@mui/icons-material/Instagram';
import TelegramIcon from '@mui/icons-material/Telegram';
import TwitterIcon from '@mui/icons-material/Twitter';
import YouTubeIcon from '@mui/icons-material/YouTube';
import useDeviceDetect from '../hooks/useDeviceDetect';
import { Stack, Box, Divider } from '@mui/material';
import moment from 'moment';
import Link from 'next/link';
import { useTranslation } from 'next-i18next';

const Footer = () => {
	const device = useDeviceDetect();
	const { t } = useTranslation('common');

	if (device == 'mobile') {
		return (
			<Stack id="footer">
				<Stack className={'footer-container'}>
					<Stack className={'main'}>
						<Stack className="left">
							<Box className="footer-left-top">
								<div className="brand-info">
									<img src="/img/logo/white_on_black2.png" alt="Veloura Logo" className="logo" />
									<p>
										{t(
											'Discover jewelry, explore product details and learn about the stores behind each piece.',
										)}
									</p>
								</div>
							</Box>

							<Box className="footer-left-bottom">
								<h1>{t('Explore Veloura')}</h1>
								<p>{t('Browse the catalog or visit Customer Service.')}</p>
								<Stack direction="row" spacing={2}><Link href="/product">{t("Products")}</Link><Link href="/cs">{t("Customer Service")}</Link></Stack>
							</Box>
						</Stack>

						<Stack className={'right'}>
							<Box className={'categories'}>
								<h1>{t('Categories')}</h1>
								<Stack className="categories-list">
									<span>{t('Ring')}</span>
									<span>{t('Necklace')}</span>
									<span>{t('Earrings')}</span>
									<span>{t('Bracelet')}</span>
									<span>{t('Diamond')}</span>
								</Stack>
							</Box>
							<Box className="useful-links">
								<Stack className="useful-list">
									<h1>{t('Useful Links')}</h1>
									<span>{t('About Veloura')}</span>
									<span>{t('Jewelry Guide')}</span>
									<span>{t('Customer Support')}</span>
									<span>{t('Shipping & Returns')}</span>
									<span>{t('Terms & Privacy')}</span>
								</Stack>
							</Box>
						</Stack>
					</Stack>

					<Stack className={'second'}>
						<Box className="divider"></Box>

						<Stack className="row2">
							<Box className="divider" />

							<Stack className="social">
								<FacebookOutlinedIcon />
								<TelegramIcon />
								<InstagramIcon />
								<TwitterIcon />
								<YouTubeIcon />
							</Stack>

							<Box className="divider" />
						</Stack>

						<Stack className="row3">
							<Stack className="bottom">
								<p>
									©Makhmud Kudratov {t('All Rights Reserved')} • {moment().year()}
								</p>
							</Stack>
							<Stack className="payment-cards"><span>{t("No card details are required; payments are not processed.")}</span></Stack>
						</Stack>
					</Stack>
				</Stack>
			</Stack>
		);
	} else {
		return (
			<Stack className={'footer-container'}>
				<Stack className={'main'}>
					<Stack className="left">
						<Box className="footer-left-top">
							<div className="brand-info">
								<img src="/img/logo/white_on_black2.png" alt="Veloura Logo" className="logo" />
								<p>
									{t(
										'Discover jewelry, explore product details and learn about the stores behind each piece.',
									)}
								</p>
							</div>
						</Box>

						<Box className="footer-left-bottom">
							<h1>{t('Explore Veloura')}</h1>
							<p>{t('Browse the catalog or visit Customer Service.')}</p>
							<Stack direction="row" spacing={2}><Link href="/product">{t("Products")}</Link><Link href="/cs">{t("Customer Service")}</Link></Stack>
						</Box>
					</Stack>

					<Stack className={'right'}>
						<Box className={'categories'}>
							<h1>{t('Categories')}</h1>
							<Stack className="categories-list">
								<span>{t('Ring')}</span>
								<span>{t('Necklace')}</span>
								<span>{t('Earrings')}</span>
								<span>{t('Bracelet')}</span>
								<span>{t('Diamond')}</span>
							</Stack>
						</Box>
						<Box className={'resources'}>
							<h1>{t('Resources')}</h1>
							<Stack className="resources-list">
								<span>{t('FAQ')}</span>
								<span>{t('Testimonials')}</span>
								<span>{t('Community')}</span>
								<span>{t('Refer-A-Friend')}</span>
								<span>{t('Statement')}</span>
							</Stack>
						</Box>
						<Box className="useful-links">
							<Stack className="useful-list">
								<h1>{t('Useful Links')}</h1>
								<span>{t('About Veloura')}</span>
								<span>{t('Jewelry Guide')}</span>
								<span>{t('Customer Support')}</span>
								<span>{t('Shipping & Returns')}</span>
								<span>{t('Terms & Privacy')}</span>
							</Stack>
						</Box>
					</Stack>
				</Stack>

				<Stack className={'second'}>
					<Box className="divider"></Box>

					<Stack className="row1">
						<Stack className="content">
							<Stack className="icon">
								<img src="/img/footer/inquiry.png" alt="Inquiry Icon" />
							</Stack>
							<Stack className="info">
								<h1>{t('Having quires?')}</h1>
								<p>{t('Feel free to reach out to us via Chat in our website')}</p>
							</Stack>
						</Stack>
						<Stack className="content">
							<Stack className="icon">
								<img src="/img/footer/location.png" alt="Location Icon" />
							</Stack>
							<Stack className="info">
								<h1>{t('Locate Us')}</h1>
								<p>{t('1234 Veloura St, Suite 100, Seoul City, South Korea')}</p>
							</Stack>
						</Stack>
						<Stack className="content">
							<Stack className="icon">
								<img src="/img/footer/call.png" alt="Call Icon" />
							</Stack>
							<Stack className="info">
								<h1>{t('Call Us Today')}</h1>
								<p>{t('For any inquiries, please contact us at 010-9380-7522')}</p>
							</Stack>
						</Stack>
						<Stack className="content">
							<Stack className="icon">
								<img src="/img/footer/inbox.png" alt="Inbox Icon" />
							</Stack>
							<Stack className="info">
								<h1>{t('Get In To Inbox')}</h1>
								<p>{t('For any inquiries, please contact us at support@veloura.com')}</p>
							</Stack>
						</Stack>
					</Stack>
					<Box className="divider"></Box>

					<Stack className="row2">
						<Box className="divider" />

						<Stack className="social">
							<FacebookOutlinedIcon />
							<TelegramIcon />
							<InstagramIcon />
							<TwitterIcon />
							<YouTubeIcon />
						</Stack>

						<Box className="divider" />
					</Stack>

					<Stack className="row3">
						<Stack className="bottom">
							<p>©Makhmud Kudratov {t('All Rights Reserved')}</p>
						</Stack>
						<Stack className="payment-cards"><span>{t("No card details are required; payments are not processed.")}</span></Stack>
					</Stack>
				</Stack>
			</Stack>
		);
	}
};

export default Footer;
