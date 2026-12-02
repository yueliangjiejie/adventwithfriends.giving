import { handleCommerce } from '../../_lib/commerce.js';

export function onRequest({request,env}) { return handleCommerce(request,env); }
