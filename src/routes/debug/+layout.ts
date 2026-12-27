import type {LayoutLoad} from "./$types";

export const load: LayoutLoad = ({params}) => {
    return {
        childRoutes: [
            {href: "/debug/concentration-dialog", label: "Concentration Dialog"},
        ],
    };
};
