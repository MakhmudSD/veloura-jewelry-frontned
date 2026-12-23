import { Stack, Typography, Button } from '@mui/material';
import { useRouter } from 'next/router';
import { useTranslation } from 'next-i18next';
import { ProductCategory } from '../../enums/product.enum';

export default function BrandsSection() {
  const router = useRouter();
  const { t } = useTranslation('common');
  return <Stack spacing={2} sx={{maxWidth: 1230, width: '100%', mx:'auto', p: 2, boxSizing:'border-box'}}>
    <Typography component="h2" variant="h5">{t('Browse jewelry by category')}</Typography>
    <Stack direction="row" gap={1} flexWrap="wrap">
      {Object.values(ProductCategory).map(category => <Button variant="outlined" key={category} onClick={() => router.push({pathname:'/product', query:{input:JSON.stringify({page:1,limit:9,sort:'createdAt',direction:'DESC',search:{categoryList:[category]}})}})}>{t(category.replaceAll('_',' '))}</Button>)}
    </Stack>
  </Stack>;
}
