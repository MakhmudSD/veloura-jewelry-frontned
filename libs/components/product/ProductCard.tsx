import { listingOptions, isRingListing } from '../../catalog/listingPresentation';
import { canAddToCart } from '../../checkout/fulfillment';
import React, { useEffect, useState } from 'react';
import { Box, IconButton, Typography } from '@mui/material';
import FavoriteIcon from '@mui/icons-material/Favorite';
import FavoriteBorderIcon from '@mui/icons-material/FavoriteBorder';
import RemoveRedEyeIcon from '@mui/icons-material/RemoveRedEye';
import ShoppingBagIcon from '@mui/icons-material/ShoppingBag';
import { useRouter } from 'next/router';
import { useReactiveVar } from '@apollo/client';
import Link from 'next/link';
import { Product } from '../../types/product/product';
import { resolveProductPhoto, productPhotoAlt, productPhotoError } from '../../config';
import { formatterStr } from '../../utils';
import { basketItemsVar, setBasketItems, userVar } from '../../../apollo/store';
import useDeviceDetect from '../../hooks/useDeviceDetect';
import { sweetBasicAlert, sweetMixinErrorAlert } from '../../sweetAlert';
import { i18n, useTranslation } from 'next-i18next';
interface ProductCardType {
	product: Product;
	likeProductHandler?: any;
	myFavorites?: boolean;
	recentlyVisited?: boolean;
	user?: any;
}

const ProductCard = ({
	product,
	likeProductHandler,
	myFavorites,
	recentlyVisited,
	user: explicitUser,
}: ProductCardType) => {
	const sessionUser = useReactiveVar(userVar);
	const user = explicitUser ?? sessionUser;
	const device = useDeviceDetect();
	const router = useRouter();
	const { t } = useTranslation('common');

	const [liked, setLiked] = useState(product?.meLiked?.[0]?.myFavorite || false);
	const [glow, setGlow] = useState(false);

	const image1 = resolveProductPhoto(product?.productImages?.[0]);
  const image2 = resolveProductPhoto(product?.productImages?.[1]);

	const handleLikeClick = (productId: string) => {
		likeProductHandler(user, productId);
		setLiked((prev) => !prev);
		setGlow(true);
		setTimeout(() => setGlow(false), 600);
	};

	const handleAdd = (id: string, title: string, image: string, price: number) => {
		const currentItems = basketItemsVar();
		const index = currentItems.findIndex((item) => item.productId === id);
    if (!canAddToCart(product, index >= 0 ? currentItems[index].itemQuantity : 0, 1) || (index < 0 && currentItems.length >= 50)) { void sweetMixinErrorAlert('Not enough available stock or cart limit reached.'); return; }
		let updatedItems = currentItems.map(row => ({...row}));

		if (index > -1) {
			updatedItems[index].itemQuantity += 1;
		} else {
			updatedItems.push({
				id,
				_id: id,
				productId: id,
				productTitle: title,
				productImages: image,
				productPrice: price,
				itemQuantity: 1,
				ringSize: null,
				weight: null,
			});
		}

		setBasketItems(updatedItems);
	};

	const pushDetailHandler = async (productId: string) => {
		router.push({ pathname: '/product/detail', query: { id: productId } });
	};

	const handleAddClick = (e: React.MouseEvent) => {
		e.stopPropagation();
		if (!user?._id) {
			sweetBasicAlert('You need to be logged in to add items to your cart!');
			return;
		}
		if (isRingListing(product.productCategory)) { void router.push({ pathname: '/product/detail', query: { id: product._id } }); return; }
		handleAdd(product._id, product.productTitle, image1, product.productPrice);
	};

	if (device === 'mobile') return <div>Product CARD</div>;

	return (
		<div className={`card-config ${recentlyVisited ? 'recently-visited' : ''}`}>
			{/* IMAGE */}
			<Box className="card-img" onClick={() => pushDetailHandler(product._id)}>
				<img className="main-img" src={image1} alt={productPhotoAlt(product.productTitle, image1)} onError={e => productPhotoError(e, product.productTitle)} />
				{product?.productImages?.[1] && image2 !== image1 && <img className="hover-img" src={image2} alt={productPhotoAlt(product.productTitle, image2)} onError={e => productPhotoError(e, product.productTitle)} />}
				{product?.productCategory && (
					<Box className="badge">
						<Typography className="badge-text">{product.productCategory}</Typography>
					</Box>
				)}
				{!recentlyVisited && (
					<div className="btn-group">
						<Box className="views">
							<span>{product?.productViews}</span>
							<RemoveRedEyeIcon style={{ fontSize: '26px', marginTop: '7px' }} />
						</Box>
						<button className="add-to-basket-btn" onClick={handleAddClick}>
							<span>Add to Cart</span>
						</button>
						<IconButton
							color="default"
							onClick={async (e: any) => {
								e.stopPropagation();
								if (!user || !user._id) {
									let message = '';
									if (i18n?.language === 'kr') {
										message = '좋아요를 누르려면 로그인해야 합니다.';
									} else if (i18n?.language === 'uz') {
										message = 'Tizimga login boling';
									} else {
										message = 'You must be logged in to like';
									}

									await sweetMixinErrorAlert(message, 2000, () => {
										router.push('/account/join'); // navigate AFTER alert closes
									});

									return;
								}
								handleLikeClick(product._id);
							}}
							title={!user?._id ? 'Login required to like' : 'Like this product'}
						>
							{liked || myFavorites || product?.meLiked?.[0]?.myFavorite ? (
								<FavoriteIcon color="primary" className={glow ? 'glow' : ''} />
							) : (
								<FavoriteBorderIcon color={!user?._id ? 'disabled' : 'inherit'} />
							)}
						</IconButton>
					</div>
				)}
			</Box>

			{/* INFO */}
			<div className="info-bottom">
				<div className="info">
					<Typography className="price">₩{formatterStr(product.productPrice)}</Typography>
					<Typography className="title">{product.productTitle}</Typography>
					<Typography variant="body2">{product.productComments || 0} comments</Typography>

					<div className="meta">
						<div className="meta-item">
							<img src="/img/icons/category-icon.png" alt="Category" />
							<span>{product.productCategory}</span>
						</div>
						<div className="meta-item">
							<img src="/img/icons/material-icon.png" alt="Material" />
							<span>{product.productMaterial}</span>
						</div>
					</div>

					<div className="types">
												{listingOptions(product).map(option => <Typography key={option} variant="caption" display="block">{option}</Typography>)}
					</div>
				</div>
			</div>
		</div>
	);
};

export default ProductCard;
