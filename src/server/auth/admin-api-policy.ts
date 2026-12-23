import { PERMISSIONS } from "@/constants/permissions";
import { expandPermissions } from "./permission-implications";
import { DIRECTORY_READ_PERMISSIONS } from "@/domains/contacts/shared/directory-navigation";
import { PRODUCT_READ_PERMISSIONS, REPORT_READ_PERMISSIONS, SYSTEM_READ_PERMISSIONS } from "@/domains/shared/ui/navigation/section-navigation";

import { TRADING_READ_PERMISSIONS } from "@/domains/trading/shared/trading-navigation";

export type AdminAccessPolicy = {
    anyOf: readonly string[];
    allOf?: readonly string[];
};

const READ_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

function anyOf(...codes: string[]): AdminAccessPolicy {
    return { anyOf: codes };
}

function publicToAuthenticatedUser(): AdminAccessPolicy {
    return { anyOf: [] };
}

export function isAdminAccessAllowed(
    policy: AdminAccessPolicy | null,
    permissions: ReadonlySet<string>,
) {
    if (!policy) return false;
    const effectivePermissions = expandPermissions(permissions);
    const anyAllowed = policy.anyOf.length === 0 || policy.anyOf.some((code) => effectivePermissions.has(code));
    const allAllowed = (policy.allOf ?? []).every((code) => effectivePermissions.has(code));
    return anyAllowed && allAllowed;
}

export function getAdminApiPolicy(pathname: string, method: string): AdminAccessPolicy | null {
    if (/^\/api\/admin\/vendors\/[^/]+\/technical-access$/.test(pathname)) return {anyOf:[PERMISSIONS.USER_MANAGE],allOf:[PERMISSIONS.SERVICE_UPDATE]};
    if (/^\/api\/admin\/technical-issues\/[^/]+\/order-follow-up$/.test(pathname)) {
        if (["GET","HEAD","OPTIONS"].includes(method.toUpperCase())) return {anyOf:[PERMISSIONS.SERVICE_VIEW],allOf:[PERMISSIONS.ORDER_VIEW]};
        if(method.toUpperCase()==="POST") return {anyOf:[PERMISSIONS.SERVICE_UPDATE],allOf:[PERMISSIONS.ORDER_UPDATE,PERMISSIONS.SERVICE_VIEW,PERMISSIONS.ORDER_VIEW]};
        return null;
    }
    if (/^\/api\/admin\/orders\/[^/]+\/technical-issues$/.test(pathname)) return ["GET","HEAD","OPTIONS"].includes(method.toUpperCase())?{anyOf:[PERMISSIONS.ORDER_VIEW],allOf:[PERMISSIONS.SERVICE_VIEW]}:null;
    if (/^\/api\/admin\/consignments(\/|$)/.test(pathname)) return anyOf(PERMISSIONS.WATCH_ACQUISITION_VIEW, PERMISSIONS.ACQUISITION_VIEW_ALL, PERMISSIONS.WATCH_ACQUISITION_CREATE, PERMISSIONS.ACQUISITION_CREATE_ALL, PERMISSIONS.WATCH_ACQUISITION_UPDATE, PERMISSIONS.ACQUISITION_UPDATE_ALL, PERMISSIONS.WATCH_ACQUISITION_APPROVE, PERMISSIONS.ACQUISITION_APPROVE_ALL, PERMISSIONS.WATCH_ACQUISITION_DELETE, PERMISSIONS.ACQUISITION_DELETE_ALL);
    if (pathname === "/api/admin/ben-code" && method === "POST") return publicToAuthenticatedUser();
    if (/^\/api\/admin\/internal-chat(\/|$)/.test(pathname) && ["GET","POST","DELETE","HEAD","OPTIONS"].includes(method.toUpperCase())) return publicToAuthenticatedUser();
    if(pathname==="/api/admin/notification-preferences"&&["GET","POST"].includes(method.toUpperCase()))return publicToAuthenticatedUser();
    if(pathname==="/api/admin/notification-policy"&&["GET","POST"].includes(method.toUpperCase()))return anyOf(PERMISSIONS.SYSTEM_JOB_VIEW);
    const normalizedMethod = method.toUpperCase();
    const read = READ_METHODS.has(normalizedMethod);

    // Ben permits conversation for active authenticated users. Each lookup,
    // approval and outcome is authorized again by the conversation service.
    if (pathname === "/api/admin/customer-assistant" && ["GET", "POST"].includes(normalizedMethod)) {
        return publicToAuthenticatedUser();
    }

    if (pathname === "/api/media/sign" && read) {
        return publicToAuthenticatedUser();
    }

    if (/^\/api\/media(\/|$)/.test(pathname)) {
        return anyOf(read ? PERMISSIONS.MEDIA_VIEW : PERMISSIONS.PRODUCT_UPDATE);
    }

    if (/^\/api\/admin\/(profile|notifications)(\/|$)/.test(pathname)) {
        return publicToAuthenticatedUser();
    }

    if (/^\/api\/admin\/personal-work(\/|$)/.test(pathname)) {
        return publicToAuthenticatedUser();
    }

    if (pathname === "/api/admin/analytics/internal-device" && normalizedMethod === "POST") {
        return anyOf(PERMISSIONS.REPORT_SALES_VIEW);
    }

    if (pathname === "/api/admin/acquisitions/quick-names" && (read || normalizedMethod === "POST")) {
        return anyOf(PERMISSIONS.WATCH_ACQUISITION_CREATE);
    }

    if (/^\/api\/admin\/contacts\/customers\/[^/]+\/orders$/.test(pathname)) {
        return read ? {anyOf: [PERMISSIONS.ORDER_VIEW], allOf: [PERMISSIONS.CUSTOMER_VIEW]} : null;
    }
    if (/^\/api\/admin\/contacts\/vendors\/[^/]+\/orders$/.test(pathname)) {
        return read ? anyOf(PERMISSIONS.PAYMENT_VIEW_ALL,PERMISSIONS.ACQUISITION_PAYMENT_VIEW,PERMISSIONS.SERVICE_PAYMENT_VIEW) : null;
    }

    if (pathname === "/api/admin/contacts") {
        // The endpoint checks the requested directory and create/update rights again.
        return anyOf(PERMISSIONS.CUSTOMER_VIEW, PERMISSIONS.SERVICE_VIEW, PERMISSIONS.ACQUISITION_VIEW_ALL, PERMISSIONS.WATCH_ACQUISITION_VIEW, PERMISSIONS.ACCESSORY_ACQUISITION_VIEW, PERMISSIONS.PRODUCT_VIEW);
    }

    if (/^\/api\/admin\/storefront(\/|$)/.test(pathname)) return anyOf(PERMISSIONS.PRODUCT_UPDATE);

    if (pathname === "/api/admin/settings/storefront-hero") {
        return anyOf(PERMISSIONS.PRODUCT_UPDATE);
    }

    if (/^\/api\/admin\/users\/technicians(\/|$)/.test(pathname)) {
        return anyOf(PERMISSIONS.SERVICE_VIEW, PERMISSIONS.TASK_VIEW, PERMISSIONS.USER_VIEW, PERMISSIONS.USER_MANAGE);
    }
    if (pathname === "/api/admin/users" && normalizedMethod === "POST") {
        return anyOf(PERMISSIONS.USER_CREATE, PERMISSIONS.USER_MANAGE);
    }
    if (/^\/api\/admin\/users\/[^/]+$/.test(pathname) && normalizedMethod === "PATCH") {
        return anyOf(PERMISSIONS.USER_UPDATE, PERMISSIONS.USER_MANAGE);
    }
    if (/^\/api\/admin\/(roles|permissions)(\/|$)/.test(pathname)) {
        return anyOf(PERMISSIONS.USER_MANAGE);
    }

    if (/^\/api\/admin\/watches(\/|$)/.test(pathname)) {
        if (read) return anyOf(PERMISSIONS.PRODUCT_VIEW);
        if (/\/(content-review|image-review|content-draft|image-draft)$/.test(pathname)) return anyOf(PERMISSIONS.PRODUCT_APPROVE);
        if (/\/quick-order$/.test(pathname)) return anyOf(PERMISSIONS.ORDER_CREATE);
        return anyOf(PERMISSIONS.PRODUCT_UPDATE);
    }

    if (pathname === "/api/admin/acquisitions/customers") return read ? {anyOf:[PERMISSIONS.WATCH_ACQUISITION_CREATE,PERMISSIONS.ACQUISITION_CREATE_ALL],allOf:[PERMISSIONS.CUSTOMER_VIEW]} : null;
    if (/^\/api\/admin\/contacts\/customers\/[^/]+\/acquisitions$/.test(pathname)) return read ? {anyOf:[PERMISSIONS.WATCH_ACQUISITION_VIEW,PERMISSIONS.ACCESSORY_ACQUISITION_VIEW,PERMISSIONS.ACQUISITION_VIEW_ALL],allOf:[PERMISSIONS.CUSTOMER_VIEW]} : null;
    if (/^\/api\/admin\/acquisitions(\/|$)/.test(pathname)) {
        if (/\/trade-in-orders$/.test(pathname)) return anyOf(PERMISSIONS.WATCH_ACQUISITION_CREATE, PERMISSIONS.ACQUISITION_CREATE_ALL);
        if (/\/payment$/.test(pathname)) {
            return anyOf(read ? PERMISSIONS.ACQUISITION_PAYMENT_VIEW : PERMISSIONS.ACQUISITION_PAYMENT_CREATE, PERMISSIONS.ACQUISITION_PAYMENT_UPDATE, PERMISSIONS.ACQUISITION_PAYMENT_DELETE, read ? PERMISSIONS.PAYMENT_VIEW_ALL : PERMISSIONS.PAYMENT_CREATE_ALL, PERMISSIONS.PAYMENT_UPDATE_ALL, PERMISSIONS.PAYMENT_DELETE_ALL);
        }
        if (read) return anyOf(PERMISSIONS.ACQUISITION_VIEW_ALL, PERMISSIONS.WATCH_ACQUISITION_VIEW, PERMISSIONS.ACCESSORY_ACQUISITION_VIEW);
        if (pathname === "/api/admin/acquisitions" || /\/(inline-submit|create-with-ai|ai-draft|line-ai-draft)$/.test(pathname)) {
            return anyOf(PERMISSIONS.ACQUISITION_CREATE_ALL, PERMISSIONS.WATCH_ACQUISITION_CREATE, PERMISSIONS.ACCESSORY_ACQUISITION_CREATE);
        }
        if (/\/(post|bulk-post)$/.test(pathname)) return anyOf(PERMISSIONS.ACQUISITION_APPROVE_ALL, PERMISSIONS.WATCH_ACQUISITION_APPROVE, PERMISSIONS.ACCESSORY_ACQUISITION_APPROVE);
        if (/\/cancel$/.test(pathname)) return anyOf(PERMISSIONS.ACQUISITION_DELETE_ALL, PERMISSIONS.WATCH_ACQUISITION_DELETE, PERMISSIONS.ACCESSORY_ACQUISITION_DELETE);
        return anyOf(PERMISSIONS.ACQUISITION_UPDATE_ALL, PERMISSIONS.WATCH_ACQUISITION_UPDATE, PERMISSIONS.ACCESSORY_ACQUISITION_UPDATE);
    }

    if (/^\/api\/admin\/sales-intake(\/|$)/.test(pathname)) return anyOf(PERMISSIONS.TASK_MANAGE);

    if (/^\/api\/admin\/orders(\/|$)/.test(pathname)) {
        if (/\/quick-form$/.test(pathname)) return anyOf(PERMISSIONS.ORDER_CREATE);
        if (/\/shipments\/active$/.test(pathname)) return anyOf(PERMISSIONS.SHIPMENT_VIEW);
        if (/\/mark-shipment-delivered$/.test(pathname)) return anyOf(PERMISSIONS.SHIPMENT_UPDATE);
        if (/\/payments?$/.test(pathname)) {
            return anyOf(read ? PERMISSIONS.ORDER_PAYMENT_VIEW : PERMISSIONS.ORDER_PAYMENT_CREATE, PERMISSIONS.ORDER_PAYMENT_UPDATE, PERMISSIONS.ORDER_PAYMENT_DELETE, read ? PERMISSIONS.PAYMENT_VIEW_ALL : PERMISSIONS.PAYMENT_CREATE_ALL, PERMISSIONS.PAYMENT_UPDATE_ALL, PERMISSIONS.PAYMENT_DELETE_ALL);
        }
        if (read) return anyOf(PERMISSIONS.ORDER_VIEW);
        if (pathname === "/api/admin/orders") return anyOf(PERMISSIONS.ORDER_CREATE);
        if (/\/(post|bulk-post|finalize-by-paid)$/.test(pathname)) return anyOf(PERMISSIONS.ORDER_APPROVE);
        if (/\/cancel$/.test(pathname)) return anyOf(PERMISSIONS.ORDER_DELETE);
        return anyOf(PERMISSIONS.ORDER_UPDATE);
    }

    if (/^\/api\/admin\/purchase-requests(\/|$)/.test(pathname)) {
        if (read) return anyOf(PERMISSIONS.ORDER_VIEW);
        if (pathname === "/api/admin/purchase-requests" && normalizedMethod === "POST") return anyOf(PERMISSIONS.ORDER_CREATE);
        if (/\/convert$/.test(pathname)) return anyOf(PERMISSIONS.ORDER_CREATE);
        return anyOf(PERMISSIONS.ORDER_UPDATE);
    }

    if (/^\/api\/admin\/payments(\/|$)/.test(pathname)) {
        if (pathname === "/api/admin/payments/expenses" && normalizedMethod === "POST") {
            return anyOf(PERMISSIONS.PAYMENT_CREATE_ALL);
        }
        return anyOf(
            ...(read
                ? [PERMISSIONS.PAYMENT_VIEW_ALL, PERMISSIONS.ORDER_PAYMENT_VIEW, PERMISSIONS.ACQUISITION_PAYMENT_VIEW, PERMISSIONS.SERVICE_PAYMENT_VIEW, PERMISSIONS.SHIPMENT_PAYMENT_VIEW]
                : [PERMISSIONS.PAYMENT_UPDATE_ALL, PERMISSIONS.PAYMENT_DELETE_ALL, PERMISSIONS.ORDER_PAYMENT_UPDATE, PERMISSIONS.ORDER_PAYMENT_DELETE, PERMISSIONS.ACQUISITION_PAYMENT_UPDATE, PERMISSIONS.ACQUISITION_PAYMENT_DELETE, PERMISSIONS.SERVICE_PAYMENT_UPDATE, PERMISSIONS.SERVICE_PAYMENT_DELETE, PERMISSIONS.SHIPMENT_PAYMENT_UPDATE, PERMISSIONS.SHIPMENT_PAYMENT_DELETE]),
        );
    }

    if (/^\/api\/admin\/shipments(\/|$)/.test(pathname)) {
        if (read) return anyOf(PERMISSIONS.SHIPMENT_VIEW);
        if (pathname === "/api/admin/shipments" && normalizedMethod === "POST") return anyOf(PERMISSIONS.SHIPMENT_CREATE);
        return anyOf(PERMISSIONS.SHIPMENT_UPDATE);
    }

    if (/^\/api\/admin\/(service-requests|service-operation)(\/|$)/.test(pathname)) {
        if (/\/payments?$/.test(pathname)) {
            return anyOf(read ? PERMISSIONS.SERVICE_PAYMENT_VIEW : PERMISSIONS.SERVICE_PAYMENT_CREATE, PERMISSIONS.SERVICE_PAYMENT_UPDATE, PERMISSIONS.SERVICE_PAYMENT_DELETE, read ? PERMISSIONS.PAYMENT_VIEW_ALL : PERMISSIONS.PAYMENT_CREATE_ALL, PERMISSIONS.PAYMENT_UPDATE_ALL, PERMISSIONS.PAYMENT_DELETE_ALL);
        }
        if (/\/watch-active$/.test(pathname)) {
            if (read) return anyOf(PERMISSIONS.SERVICE_VIEW);
            if (normalizedMethod === "POST") return anyOf(PERMISSIONS.SERVICE_CREATE);
            return anyOf(PERMISSIONS.SERVICE_UPDATE);
        }
        if (read) return anyOf(PERMISSIONS.SERVICE_VIEW);
        if (pathname === "/api/admin/service-requests" || /\/from-product$/.test(pathname)) {
            return anyOf(PERMISSIONS.SERVICE_CREATE);
        }
        return anyOf(PERMISSIONS.SERVICE_UPDATE);
    }
    if (/^\/api\/admin\/(technical-issues|maintenance-records)(\/|$)/.test(pathname)) {
        if (read) return anyOf(PERMISSIONS.SERVICE_VIEW);
        if (pathname === "/api/admin/technical-issues") return anyOf(PERMISSIONS.SERVICE_CREATE);
        if (normalizedMethod === "DELETE") return anyOf(PERMISSIONS.SERVICE_DELETE);
        return anyOf(PERMISSIONS.SERVICE_UPDATE);
    }
    if (/^\/api\/admin\/(service-catalog|technical-catalogs|catalogs\/technical)(\/|$)/.test(pathname)) {
        return anyOf(read ? PERMISSIONS.SERVICE_VIEW : PERMISSIONS.SERVICE_UPDATE);
    }

    if (/^\/api\/admin\/media(\/|$)/.test(pathname)) {
        return anyOf(read ? PERMISSIONS.MEDIA_VIEW : PERMISSIONS.PRODUCT_UPDATE);
    }

    if (/^\/api\/admin\/media-posts(\/|$)/.test(pathname)) {
        return anyOf(read ? PERMISSIONS.MEDIA_VIEW : PERMISSIONS.PRODUCT_UPDATE);
    }

    if (/^\/api\/admin\/task-items\/manual-transition$/.test(pathname)) {
        return anyOf(
            PERMISSIONS.TASK_MANAGE,
            PERMISSIONS.PAYMENT_UPDATE_ALL,
            PERMISSIONS.ORDER_PAYMENT_UPDATE,
            PERMISSIONS.ACQUISITION_PAYMENT_UPDATE,
            PERMISSIONS.SERVICE_PAYMENT_UPDATE,
            PERMISSIONS.SHIPMENT_PAYMENT_UPDATE,
            PERMISSIONS.SHIPMENT_UPDATE,
            PERMISSIONS.ORDER_UPDATE,
            PERMISSIONS.SERVICE_UPDATE,
            PERMISSIONS.PRODUCT_UPDATE,
        );
    }
    if (/^\/api\/admin\/coordination(\/|$)/.test(pathname)) {
        if (/\/activity$/.test(pathname)) return anyOf(PERMISSIONS.TASK_VIEW, PERMISSIONS.ACTIVITY_READ);
        return anyOf(PERMISSIONS.TASK_VIEW);
    }
    if (/^\/api\/admin\/business-entity-preview\/activity(\/|$)/.test(pathname)) {
        return anyOf(PERMISSIONS.ACTIVITY_READ);
    }
    if (/^\/api\/admin\/business-entity-preview(\/|$)/.test(pathname)) {
        return anyOf(read ? PERMISSIONS.TASK_VIEW : PERMISSIONS.ACTIVITY_EDIT);
    }

    if (/^\/api\/admin\/system\/(jobs|health)(\/|$)/.test(pathname)) {
        return anyOf(PERMISSIONS.SYSTEM_JOB_VIEW);
    }
    if (/^\/api\/admin\/system\/(workflows|blueprints)(\/|$)/.test(pathname)) {
        if (/\/validate$/.test(pathname)) return anyOf(PERMISSIONS.TASK_VIEW);
        return anyOf(read ? PERMISSIONS.TASK_VIEW : PERMISSIONS.WORK_CASE_MANAGE);
    }
    if (/^\/api\/admin\/system\/projections(\/|$)/.test(pathname)) {
        return anyOf(PERMISSIONS.SYSTEM_JOB_VIEW);
    }
    if (/^\/api\/admin\/customers(\/|$)/.test(pathname)) {
        return anyOf(PERMISSIONS.CUSTOMER_VIEW, PERMISSIONS.ORDER_VIEW);
    }
    if (/^\/api\/admin\/vendors(\/|$)/.test(pathname)) {
        return anyOf(PERMISSIONS.SERVICE_VIEW, PERMISSIONS.ACQUISITION_VIEW_ALL, PERMISSIONS.WATCH_ACQUISITION_VIEW, PERMISSIONS.ACCESSORY_ACQUISITION_VIEW, PERMISSIONS.PRODUCT_VIEW);
    }
    if (/^\/api\/admin\/post-targets(\/|$)/.test(pathname)) {
        return anyOf(PERMISSIONS.PRODUCT_VIEW);
    }

    return null;
}

export function getAdminPagePolicy(pathname: string): AdminAccessPolicy | null {
    if (/^\/admin\/consignments(?:\/new)?$/.test(pathname)) return anyOf(PERMISSIONS.WATCH_ACQUISITION_VIEW, PERMISSIONS.ACQUISITION_VIEW_ALL);
    if (pathname === "/admin/trading") return anyOf(...TRADING_READ_PERMISSIONS);
    if (pathname === "/admin/system") return anyOf(...SYSTEM_READ_PERMISSIONS);
    if (pathname === "/admin/reports") return anyOf(...REPORT_READ_PERMISSIONS);
    if (pathname === "/admin/ben/media") return anyOf(PERMISSIONS.TASK_VIEW);
    if (pathname === "/admin/ben/watches") return anyOf(PERMISSIONS.PRODUCT_VIEW);
    if (pathname === "/admin/products") return anyOf(...PRODUCT_READ_PERMISSIONS);
    if (pathname === "/admin/directory") return anyOf(...DIRECTORY_READ_PERMISSIONS);
    if (pathname === "/admin/ben") return publicToAuthenticatedUser();
    if (/^\/admin\/ben\/work\/[^/]+$/.test(pathname)) return anyOf(PERMISSIONS.TASK_VIEW);
    if (pathname === "/admin" || pathname.startsWith("/admin/dashboard")) return anyOf(PERMISSIONS.DASHBOARD_VIEW);
    if (/^\/admin\/(profile|users\/profile)(\/|$)/.test(pathname)) return publicToAuthenticatedUser();
    if (/^\/admin\/personal-work(\/|$)/.test(pathname)) return publicToAuthenticatedUser();
    if (/^\/admin\/acquisitions\/(accessories|straps|clasps)\/new$/.test(pathname)) return anyOf(PERMISSIONS.ACCESSORY_ACQUISITION_CREATE, PERMISSIONS.ACQUISITION_CREATE_ALL);
    if (/^\/admin\/acquisitions\/(watches\/)?new$/.test(pathname)) return anyOf(PERMISSIONS.WATCH_ACQUISITION_CREATE, PERMISSIONS.ACQUISITION_CREATE_ALL);
    if (/^\/admin\/acquisitions(\/|$)/.test(pathname)) return anyOf(PERMISSIONS.ACQUISITION_VIEW_ALL, PERMISSIONS.WATCH_ACQUISITION_VIEW, PERMISSIONS.ACCESSORY_ACQUISITION_VIEW);
    if (pathname === "/admin/watches/new") return anyOf(PERMISSIONS.PRODUCT_CREATE);
    if (/^\/admin\/watches\/[^/]+\/edit$/.test(pathname)) return anyOf(PERMISSIONS.PRODUCT_UPDATE);
    if (/^\/admin\/watches(\/|$)/.test(pathname)) return anyOf(PERMISSIONS.PRODUCT_VIEW);
    if (pathname === "/admin/orders/new") return anyOf(PERMISSIONS.ORDER_CREATE);
    if (/^\/admin\/orders\/[^/]+\/edit$/.test(pathname)) return anyOf(PERMISSIONS.ORDER_UPDATE);
    if (/^\/admin\/orders(\/|$)/.test(pathname)) return anyOf(PERMISSIONS.ORDER_VIEW);
    if (/^\/admin\/purchase-requests(\/|$)/.test(pathname)) return anyOf(PERMISSIONS.ORDER_VIEW);
    if (/^\/admin\/payments(\/|$)/.test(pathname)) return anyOf(PERMISSIONS.PAYMENT_VIEW_ALL, PERMISSIONS.ORDER_PAYMENT_VIEW, PERMISSIONS.ACQUISITION_PAYMENT_VIEW, PERMISSIONS.SERVICE_PAYMENT_VIEW, PERMISSIONS.SHIPMENT_PAYMENT_VIEW);
    if (/^\/admin\/shipments(\/|$)/.test(pathname)) return anyOf(PERMISSIONS.SHIPMENT_VIEW);
    if (/^\/admin\/(services|catalogs\/technical)(\/|$)/.test(pathname)) return anyOf(PERMISSIONS.SERVICE_VIEW);
    if (/^\/admin\/media(\/|$)/.test(pathname)) return anyOf(PERMISSIONS.MEDIA_VIEW);
    if (/^\/admin\/media-posts\/[^/]+$/.test(pathname)) return anyOf(PERMISSIONS.MEDIA_VIEW);
    if (/^\/admin\/straps(\/|$)/.test(pathname)) return anyOf(PERMISSIONS.ACCESSORY_VIEW);
    if (/^\/admin\/(tasks|task-items|work-cases|workflows|coordination)(\/|$)/.test(pathname)) return anyOf(PERMISSIONS.TASK_VIEW);
    if (/^\/admin\/activity(\/|$)/.test(pathname)) return anyOf(PERMISSIONS.ACTIVITY_READ);
    if (/^\/admin\/system\/(jobs|job-logs|channels|health)(\/|$)/.test(pathname)) return anyOf(PERMISSIONS.SYSTEM_JOB_VIEW);
    if (/^\/admin\/system\/(workflows|blueprints)(\/|$)/.test(pathname)) return anyOf(PERMISSIONS.TASK_VIEW, PERMISSIONS.WORK_CASE_MANAGE);
    if (pathname === "/admin/users/new") return anyOf(PERMISSIONS.USER_CREATE, PERMISSIONS.USER_MANAGE);
    if (pathname === "/admin/users/roles") return anyOf(PERMISSIONS.USER_MANAGE);
    if (/^\/admin\/users(\/|$)/.test(pathname)) return anyOf(PERMISSIONS.USER_VIEW, PERMISSIONS.USER_MANAGE);
    if (pathname === "/admin/storefront/media") return anyOf(PERMISSIONS.PRODUCT_UPDATE);
    if (/^\/admin\/vendors(\/|$)/.test(pathname)) return anyOf(PERMISSIONS.SERVICE_VIEW, PERMISSIONS.ACQUISITION_VIEW_ALL, PERMISSIONS.WATCH_ACQUISITION_VIEW, PERMISSIONS.ACCESSORY_ACQUISITION_VIEW, PERMISSIONS.PRODUCT_VIEW);
    if (pathname === "/admin/storefront/home") return anyOf(PERMISSIONS.PRODUCT_UPDATE);
    if (/^\/admin\/settings\/storefront(\/|$)/.test(pathname)) return anyOf(PERMISSIONS.PRODUCT_UPDATE);
    if (pathname === "/admin/settings/storefront-hero") return anyOf(PERMISSIONS.PRODUCT_UPDATE);
    if (/^\/admin\/settings(\/|$)/.test(pathname)) return anyOf(PERMISSIONS.TASK_VIEW);
    if (/^\/admin\/customers(\/|$)/.test(pathname)) return anyOf(PERMISSIONS.CUSTOMER_VIEW);
    if (pathname === "/admin/reports/finance") {
        return {
            anyOf: [PERMISSIONS.REPORT_FINANCE_VIEW],
            allOf: [PERMISSIONS.PRODUCT_COST_VIEW, PERMISSIONS.PAYMENT_VIEW_ALL],
        };
    }
    if (pathname === "/admin/reports/sales") return anyOf(PERMISSIONS.REPORT_SALES_VIEW);
    if (pathname === "/admin/reports/overview") return anyOf(PERMISSIONS.DASHBOARD_VIEW);
    if (/^\/admin\/reports(\/|$)/.test(pathname)) {
        return anyOf(PERMISSIONS.REPORT_SALES_VIEW, PERMISSIONS.REPORT_FINANCE_VIEW);
    }
    if (/^\/admin\/ui-tests?(\/|$)/.test(pathname)) return anyOf(PERMISSIONS.USER_MANAGE);

    return null;
}
