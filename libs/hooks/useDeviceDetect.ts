import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
const useDeviceDetect = (): string => {
  const { pathname } = useRouter();
  const [device, setDevice] = useState('desktop');
  useEffect(() => {
    const narrow = window.matchMedia('(max-width: 1279px)');
    const responsive = ['/', '/product', '/product/detail', '/store', '/store/detail', '/cs', '/account/join', '/checkout', '/checkout/success', '/engineering'].includes(pathname);
    const mobileUA = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
    const update = () => setDevice((responsive && narrow.matches) || mobileUA ? 'mobile' : 'desktop');
    update();
    narrow.addEventListener('change', update);
    return () => narrow.removeEventListener('change', update);
  }, [pathname]);
  return device;
};
export default useDeviceDetect;
