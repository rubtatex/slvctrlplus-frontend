import { createRouter, createWebHistory } from 'vue-router';
import LayoutWithMenu from '../layouts/LayoutWithMenu.vue';
import {useBackendStore} from '@/stores/backend';

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      name: 'welcome',
      components: {
        default: () => import('../views/WelcomeView.vue'),
        layout: LayoutWithMenu,
      },
    },
    {
      path: '/mission-control',
      name: 'mission-control',
      components: {
        default: () => import('../views/MissionControlView.vue'),
        layout: LayoutWithMenu,
      },
    },
    {
      path: '/mission-control/device/:id',
      component: () => import('../views/MissionControlSingleView.vue'),
    },
    {
      path: '/automation',
      name: 'automation',
      components: {
        default: () => import('../views/AutomationView.vue'),
        layout: LayoutWithMenu,
      },
    },
    {
      path: '/devices',
      name: 'devices',
      // route level code-splitting
      // this generates a separate chunk (About.[hash].js) for this route
      // which is lazy-loaded when the route is visited.
      components: {
        default: () => import('../views/DevicesView.vue'),
        layout: LayoutWithMenu,
      },
    },
    {
      path: '/integrations',
      name: 'integrations',
      components: {
        default: () => import('../views/IntegrationsView.vue'),
        layout: LayoutWithMenu,
      },
    },
    {
      path: '/health',
      // System health now lives in the server settings; keep old links working
      redirect: { name: 'serverSettings', query: { tab: 'server' } },
    },
    {
      path: '/settings',
      name: 'serverSettings',
      components: {
        default: () => import('../views/SettingsView.vue'),
        layout: LayoutWithMenu,
      },
    },
    {
      path: '/start',
      name: 'start', // Make sure this is set
      component: () => import('@/views/BackendUrl.vue')
    },
    {
      path: '/:pathMatch(.*)*',
      name: 'not-found',
      components: {
        default: () => import('../views/NotFoundView.vue'),
        layout: LayoutWithMenu,
      },
    },
  ],
});

router.beforeEach((to, from, next) => {
  const backend = useBackendStore()
  if (!backend.backendUrl && to.name !== 'start') {
    next({name: 'start'});
  } else if (backend.backendUrl && to.name === 'start') {
    next({name: 'welcome'})
  } else {
    next()
  }
})

export default router;
