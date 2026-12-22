import { Stack } from "@mui/system";
import useDeviceDetect from "../../hooks/useDeviceDetect";
import { useTranslation } from "next-i18next";

const Shipping = () => {
        const device = useDeviceDetect();
      const { t } = useTranslation('common');

    if(device === 'mobile') {
        return (
            <Stack className="shipping mobile">
                <Stack className="container">
                    <Stack className="shipping-content">
                        <Stack className="shipping-icon">
                            <img src="/img/shipping/delivery.svg" alt="Shipping Icon" />
                        </Stack>
                        <Stack className="shipping-info">
                            <h1>{t('Delivery information')}</h1>
                            <p>
                                {t('Confirm delivery options and costs with the store.')}
                            </p>
                        </Stack>                                
                    </Stack>
                    <Stack className="shipping-content">
                        <Stack className="shipping-icon">
                            <img src="/img/shipping/customer-servic.svg" alt="CS Icon" />
                        </Stack>
                        <Stack className="shipping-info">
                            <h1>{t('Customer Service')}</h1>
                            <p>
                                {t('Visit Customer Service for questions about the platform.')}
                            </p>
                        </Stack>                                
                    </Stack>
                    <Stack className="shipping-content">
                        <Stack className="shipping-icon">
                            <img src="/img/shipping/return.svg" alt="Return Icon" />
                        </Stack>
                        <Stack className="shipping-info">
                            <h1>{t('Returns information')}</h1>
                            <p>
                                {t('Confirm return terms with the store before ordering.')}
                            </p>
                        </Stack>                                
                    </Stack>
                    <Stack className="shipping-content">
                        <Stack className="shipping-icon">
                            <img src="/img/shipping/payment.svg" alt="Payment Icon" />
                        </Stack>
                        <Stack className="shipping-info">
                            <h1>{t('Demo checkout')}</h1>
                            <p>
                                {t('No card details are required; payments are not processed.')}
                            </p>
                        </Stack>                                
                    </Stack>
                </Stack>
            </Stack>
        );
    } 
    return (
        <Stack className="shipping">
            <Stack className="container">
                <Stack className="shipping-content">
                    <Stack className="shipping-icon">
                        <img src="/img/shipping/delivery.svg" alt="Shipping Icon" />
                    </Stack>
                    <Stack className="shipping-info">
                        <h1>{t('Delivery information')}</h1>
                        <p>
                        {t('Confirm delivery options and costs with the store.')}
                        </p>
                    </Stack>                                
                </Stack>
                <Stack className="shipping-content">
                    <Stack className="shipping-icon">
                        <img src="/img/shipping/customer-servic.svg" alt="CS Icon" />
                    </Stack>
                    <Stack className="shipping-info">
                        <h1>{t('Customer Service')}</h1>
                        <p>
                            {t('Visit Customer Service for questions about the platform.')}
                        </p>
                    </Stack>                                
                </Stack>
                <Stack className="shipping-content">
                    <Stack className="shipping-icon">
                        <img src="/img/shipping/return.svg" alt="Return Icon" />
                    </Stack>
                    <Stack className="shipping-info">
                        <h1>{t('Returns information')}</h1>
                        <p>
                            {t('Confirm return terms with the store before ordering.')}
                        </p>
                    </Stack>                                
                </Stack>
                <Stack className="shipping-content">
                    <Stack className="shipping-icon">
                        <img src="/img/shipping/payment.svg" alt="Payment Icon" />
                    </Stack>
                    <Stack className="shipping-info">
                        <h1>{t('Demo checkout')}</h1>
                        <p>
                            {t('No card details are required; payments are not processed.')}
                        </p>
                    </Stack>                                
                </Stack>
            </Stack>
        </Stack>
    );
}

export default Shipping;