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

									<Link href="/community">{t('Jewelry Guide')}</Link>
									<Link href="/cs?tab=contact">{t('Customer Support')}</Link>


								</Stack>
							</Box>
						</Stack>
					</Stack>

					<Stack className={'second'}>
						<Box className="divider"></Box>

						<Stack className="row2">
							<Box className="divider" />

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
								<Link href="/cs?tab=faq">{t('FAQ')}</Link>

								<Link href="/community">{t('Community')}</Link>


							</Stack>
						</Box>
						<Box className="useful-links">
							<Stack className="useful-list">
								<h1>{t('Useful Links')}</h1>

								<Link href="/community">{t('Jewelry Guide')}</Link>
								<Link href="/cs?tab=contact">{t('Customer Support')}</Link>


							</Stack>
						</Box>
					</Stack>
				</Stack>

				<Stack className={'second'}>
					<Box className="divider"></Box>

					<Stack className="row1">
						<Stack className="content">
							<Stack className="info">
								<h1><Link href="/cs?tab=contact">{t('Customer Service')}</Link></h1>
							</Stack>
						</Stack>
					</Stack>
					<Box className="divider"></Box>

					<Stack className="row2">
						<Box className="divider" />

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
