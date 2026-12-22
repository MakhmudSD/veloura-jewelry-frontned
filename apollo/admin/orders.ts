import { gql } from '@apollo/client';
export const GET_ORDERS_BY_ADMIN = gql`
  query GetOrdersByAdmin($input: AdminOrderInquiry!) {
    getOrdersByAdmin(input: $input) { _id orderStatus inventoryState orderTotal createdAt }
  }
`;
export const GET_ORDER_BY_ADMIN = gql`
  query GetOrderByAdmin($orderId: String!) {
    getOrderByAdmin(orderId: $orderId) {
      _id orderStatus inventoryState orderTotal createdAt
      orderItems { _id productId itemQuantity itemPrice productData { _id productTitle productImages } }
    }
  }
`;
export const PROCESS_ORDER_BY_ADMIN = gql`mutation ProcessOrderByAdmin($orderId: String!) { processOrderByAdmin(orderId: $orderId) { _id orderStatus inventoryState } }`;
export const FINISH_ORDER_BY_ADMIN = gql`mutation FinishOrderByAdmin($orderId: String!) { finishOrderByAdmin(orderId: $orderId) { _id orderStatus inventoryState } }`;
export const CANCEL_ORDER_BY_ADMIN = gql`mutation CancelOrderByAdmin($orderId: String!) { cancelOrderByAdmin(orderId: $orderId) { _id orderStatus inventoryState } }`;
