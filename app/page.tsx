"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import dynamic from "next/dynamic";
import { supabase, authFetch, handleDeviceRevokedRedirect } from "@/lib/supabase";
import { fbGraphFetch } from "@/lib/fb-client";
import type { InvoiceData } from "@/components/DigitalInvoiceModal";

const AICopywriterTab = dynamic(() => import("@/components/AICopywriterTab"), { ssr: false });
const SettingsTab = dynamic(() => import("@/components/SettingsTab"), { ssr: false });
const PaymentsTab = dynamic(() => import("@/components/PaymentsTab"), { ssr: false });
const HelpCenterTab = dynamic(() => import("@/components/HelpCenterTab"), { ssr: false });
const TelegramTab = dynamic(() => import("@/components/TelegramTab"), { ssr: false });
const SmartRulesModal = dynamic(() => import("@/components/SmartRulesModal"), { ssr: false });
const DigitalInvoiceModal = dynamic(() => import("@/components/DigitalInvoiceModal"), { ssr: false });
const TradingViewAnalytics = dynamic(() => import("@/components/TradingViewAnalytics"), { ssr: false });
const RecoveryPasswordModal = dynamic(() => import("@/components/RecoveryPasswordModal"), { ssr: false });
const BankTransactionsPanel = dynamic(() => import("@/components/BankTransactionsPanel"), { ssr: false });
const RevenueHistoryModal = dynamic(() => import("@/components/RevenueHistoryModal"), { ssr: false });


const translations = {
  kh: {
    mainMenu: "ម៉ឺនុយមេ",
    toolsSuite: "ឧបករណ៍ជំនួយ",
    createCampaign: "បង្កើតយុទ្ធនាការ",
    manageCampaign: "គ្រប់គ្រងយុទ្ធនាការ",
    aiCopywriter: "ជំនួយការ AI",
    subscriptions: "គ្រប់គ្រងអតិថិជន",
    telegramBot: "ភ្ជាប់តេឡេក្រាម",
    smartRulesDesc: "ការពារខាតលុយ ២៤/៧",
    settings: "ការកំណត់",
    payments: "ការទូទាត់",
    changePassword: "Account & Security",
    logout: "ចេញពីប្រព័ន្ធ",
    syncNow: "ទាញទិន្នន័យ",
    renewNow: "បន្តកញ្ចប់ឥឡូវនេះ →",
    createShort: "បង្កើត",
    manageShort: "គ្រប់គ្រង",
    languageLabel: "ភាសា",
  },
  en: {
    mainMenu: "MAIN MENU",
    toolsSuite: "TOOLS & SUITE",
    createCampaign: "Create Campaign",
    manageCampaign: "Manage Campaigns",
    aiCopywriter: "AI Copywriter",
    subscriptions: "Manage Subscriptions",
    telegramBot: "Telegram Bot",
    smartRulesDesc: "24/7 Loss Protection",
    settings: "Settings",
    payments: "Payments",
    changePassword: "Account & Security",
    logout: "Logout",
    syncNow: "Sync Data",
    renewNow: "Renew Now →",
    createShort: "Create",
    manageShort: "Manage",
    languageLabel: "Language",
  }
};

// 🌟 Option សម្រាប់ជ្រើសរើសថ្ងៃ
const datePresetOptions = [
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: 'last_7d', label: 'Last 7 days' },
  { value: 'last_14d', label: 'Last 14 days' },
  { value: 'last_30d', label: 'Last 30 days' },
  { value: 'this_month', label: 'This month' },
  { value: 'last_month', label: 'Last month' },
  { value: 'maximum', label: 'Lifetime' },
];

export default function Home() {
  const alertedAdsRef = useRef<Set<string>>(new Set());
  const alertedApprovedAdsRef = useRef<Set<string>>(new Set());
  const alertedAccountsRef = useRef<Set<string>>(new Set());

  // 🌟 State & Handler សម្រាប់ Cyber Floating Toast Notifications (ជំនួស alert() ទាំងអស់ ១០០%)
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info'; title?: string } | null>(null);
  const toastTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const showToast = useCallback((message: string, type: 'success' | 'error' | 'info' = 'success', title?: string) => {
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    setToast({ message, type, title });
    toastTimeoutRef.current = setTimeout(() => {
      setToast(null);
    }, 3500); // បាត់ទៅវិញដោយស្វ័យប្រវត្តិក្នងរយៈពេល ៣.៥ វិនាទី
  }, []);

  // 🌟 Shadowing alert() ដើមរបស់ Browser ដើម្បីឱ្យការហៅ alert() ទាំងអស់រត់ចូល Cyber Floating Toast ស្វ័យប្រវត្តិ
  const alert = useCallback((msg: any) => {
    const text = typeof msg === 'object' ? JSON.stringify(msg) : String(msg || '');
    const isSuccess = text.includes('✅') || text.toLowerCase().includes('success') || text.includes('ជោគជ័យ');
    const isError = text.includes('❌') || text.includes('⚠️') || text.toLowerCase().includes('error') || text.includes('បរាជ័យ') || text.includes('ខកខាន') || text.includes('បដិសេធ') || text.includes('រកមិនឃើញ');
    const type: 'success' | 'error' | 'info' = isSuccess ? 'success' : isError ? 'error' : 'info';
    showToast(text, type);
  }, [showToast]);

  const [canUseAutoFill, setCanUseAutoFill] = useState(true);

  useEffect(() => {
    // ពិនិត្យមើលសិទ្ធិប្រើប្រាស់ពេលទំព័រដើរដំបូង
    const checkAutoFillLimit = () => {
      const lastUsedStr = localStorage.getItem('lastAiAutoFillDate');
      if (lastUsedStr) {
        const lastUsedDate = new Date(parseInt(lastUsedStr, 10));
        const today = new Date();

        // ប្រៀបធៀបតែថ្ងៃ ខែ ឆ្នាំ (មិនគិតម៉ោង)
        if (
          lastUsedDate.getDate() === today.getDate() &&
          lastUsedDate.getMonth() === today.getMonth() &&
          lastUsedDate.getFullYear() === today.getFullYear()
        ) {
          setCanUseAutoFill(false); // បានប្រើរួចហើយថ្ងៃនេះ
        }
      }
    };

    if (typeof window !== 'undefined') {
       checkAutoFillLimit();
    }
  }, []);

  // សម្រាប់ AI Audit
  const [canUseAiAudit, setCanUseAiAudit] = useState(true);

  useEffect(() => {
    const checkAiAuditLimit = () => {
      const lastUsedStr = localStorage.getItem('lastAiAuditDate');
      if (lastUsedStr) {
        const lastUsedDate = new Date(parseInt(lastUsedStr, 10));
        const today = new Date();

        // ប្រៀបធៀបតែថ្ងៃ ខែ ឆ្នាំ
        if (
          lastUsedDate.getDate() === today.getDate() &&
          lastUsedDate.getMonth() === today.getMonth() &&
          lastUsedDate.getFullYear() === today.getFullYear()
        ) {
          setCanUseAiAudit(false); // បានប្រើរួចហើយថ្ងៃនេះ
        }
      }
    };

    if (typeof window !== 'undefined') {
       checkAiAuditLimit();
    }
  }, []);

  const [isMobileSettingsOpen, setIsMobileSettingsOpen] = useState(false);

  const [showSettingSubTabs, setShowSettingSubTabs] = useState(false);

  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // =====================================================================
  // 🌟 ប្រព័ន្ធ 3-in-1 Smart Edit Modal (ទាញទិន្នន័យដើមទាំង ៣ ផ្នែកមកបំពេញ 100%)
  // =====================================================================
  const [isFullEditModalOpen, setIsFullEditModalOpen] = useState(false);
  const [fullEditContext, setFullEditContext] = useState({ campaignId: '', adsetId: '', adId: '' });
  const [isSavingFullEdit, setIsSavingFullEdit] = useState(false);

  // មុខងារចាប់យកជួរដែលបានធីក (Tick) ជាក់ស្ដែងលើតារាង
  const getTickedItemForEdit = (list: any[], selectedIds: string[]) => {
    if (!list || list.length === 0) return null;
    if (typeof document !== "undefined") {
      const rows = document.querySelectorAll("tbody tr");
      for (let i = 0; i < rows.length; i++) {
        const cb = rows[i].querySelector('input[type="checkbox"]') as HTMLInputElement;
        if (cb && cb.checked && list[i]) return list[i];
      }
    }
    const matched = list.filter(item => selectedIds.some(id => String(id) === String(item.id)));
    return matched.length > 0 ? matched[matched.length - 1] : null;
  };

  // 🌟 មុខងារពេលចុចប៊ូតុង Edit ធំ៖ ទាញយកទិន្នន័យដើមពី Facebook ទាំង Campaign, Ad Set, Placements និង Ad
  const handleOpenFullEditModal = async () => {
    if (!isFbConnected) {
      alert("⚠️ សូម Connect Facebook ជាមុនសិន!");
      return;
    }

    let targetCampId = '';
    let targetAdsetId = '';
    let targetAdId = '';

    // ១. ឆែករកធាតុដែលបាន Select តាម Tab បច្ចុប្បន្ន
    if (activeManageTab === 'CAMPAIGNS') {
      const camp = getTickedItemForEdit(campaignsList, selectedCampaigns);
      if (!camp) return alert("⚠️ សូមធីក (Tick) ជ្រើសរើស Campaign យ៉ាងហោចណាស់មួយជាមុនសិន!");
      targetCampId = camp.id;
    } else if (activeManageTab === 'ADSETS') {
      const adset = getTickedItemForEdit(adsetsList, selectedAdSets);
      if (!adset) return alert("⚠️ សូមធីក (Tick) ជ្រើសរើស Ad Set យ៉ាងហោចណាស់មួយជាមុនសិន!");
      targetAdsetId = adset.id;
      targetCampId = adset.campaign_id || selectedCampaigns[0] || '';
    } else if (activeManageTab === 'ADS') {
      const ad = getTickedItemForEdit(adsList, selectedAds);
      if (!ad) return alert("⚠️ សូមធីក (Tick) ជ្រើសរើស Ad យ៉ាងហោចណាស់មួយជាមុនសិន!");
      targetAdId = ad.id;
      targetAdsetId = ad.adset_id || '';
      targetCampId = ad.campaign_id || selectedCampaigns[0] || '';
    }

    showToast("⏳ កំពុងទាញយកទិន្នន័យដើមទាំង ៣ ផ្នែកពី Facebook...", "info");

    try {
      // ២. ស្វែងរក ID ដែលជាប់ទាក់ទងគ្នាទាំង ៣ ផ្នែក (Campaign <-> Ad Set <-> Ad)
      if (targetAdId && (!targetAdsetId || !targetCampId)) {
        const r = await fbGraphFetch(`${targetAdId}?fields=adset_id,campaign_id`);
        const d = await r.json();
        if (d.adset_id) targetAdsetId = d.adset_id;
        if (d.campaign_id) targetCampId = d.campaign_id;
      }

      if (targetAdsetId && !targetCampId) {
        const r = await fbGraphFetch(`${targetAdsetId}?fields=campaign_id`);
        const d = await r.json();
        if (d.campaign_id) targetCampId = d.campaign_id;
      }

      if (targetCampId && !targetAdsetId) {
        const r = await fbGraphFetch(`${targetCampId}/adsets?fields=id&limit=1`);
        const d = await r.json();
        if (d?.data?.[0]?.id) targetAdsetId = d.data[0].id;
      }

      if (targetAdsetId && !targetAdId) {
        const r = await fbGraphFetch(`${targetAdsetId}/ads?fields=id&limit=1`);
        const d = await r.json();
        if (d?.data?.[0]?.id) targetAdId = d.data[0].id;
      } else if (targetCampId && !targetAdId) {
        const r = await fbGraphFetch(`${targetCampId}/ads?fields=id&limit=1`);
        const d = await r.json();
        if (d?.data?.[0]?.id) targetAdId = d.data[0].id;
      }

      // ៣. ទាញយកទិន្នន័យ Campaign ដើម
      let campHasBudget = false;
      if (targetCampId) {
        const cRes = await fbGraphFetch(`${targetCampId}?fields=name,daily_budget,lifetime_budget`);
        const cData = await cRes.json();
        if (!cData.error) {
          if (cData.name) setCampaignName(cData.name);
          if (cData.daily_budget) {
            setBudgetType("DAILY");
            setBudget((Number(cData.daily_budget) / 100).toString());
            campHasBudget = true;
          } else if (cData.lifetime_budget) {
            setBudgetType("LIFETIME");
            setBudget((Number(cData.lifetime_budget) / 100).toString());
            campHasBudget = true;
          }
        }
      }

      // ៤. ទាញយកទិន្នន័យ Ad Set ដើម (Name, Budget, Location, Gender, Age, Interests, Placements + ប្រអប់តូចៗ)
      if (targetAdsetId) {
        const asRes = await fbGraphFetch(`${targetAdsetId}?fields=name,daily_budget,lifetime_budget,targeting,promoted_object`);
        const asData = await asRes.json();
        if (!asData.error) {
          if (asData.name) setAdsetName(asData.name);
          if (!campHasBudget) {
            if (asData.daily_budget) {
              setBudgetType("DAILY");
              setBudget((Number(asData.daily_budget) / 100).toString());
            } else if (asData.lifetime_budget) {
              setBudgetType("LIFETIME");
              setBudget((Number(asData.lifetime_budget) / 100).toString());
            }
          }

          // ទាញយក Page ID ពី Ad Set
          if (asData.promoted_object?.page_id) {
            const pId = String(asData.promoted_object.page_id);
            setSelectedPage(pId);
            const foundPage = pages.find(p => String(p.id) === pId) || facebookPages.find(p => String(p.id) === pId);
            if (foundPage?.name) setFbPageName(foundPage.name);
          }

          // បំបែកទិន្នន័យ Targeting & Placements
          const t = asData.targeting;
          if (t) {
            if (t.age_min) setAgeMin(String(t.age_min));
            if (t.age_max) setAgeMax(String(t.age_max));

            if (t.genders && t.genders.length > 0) {
              if (t.genders[0] === 1) setGender("MALE");
              else if (t.genders[0] === 2) setGender("FEMALE");
              else setGender("ALL");
            } else {
              setGender("ALL");
            }

            // ទាញយក Interests (Detailed Targeting)
            const interestNames: string[] = [];
            if (t.flexible_spec && Array.isArray(t.flexible_spec)) {
              t.flexible_spec.forEach((spec: any) => {
                if (spec.interests && Array.isArray(spec.interests)) {
                  spec.interests.forEach((intObj: any) => {
                    if (intObj.name) interestNames.push(intObj.name);
                  });
                }
              });
            }
            if (t.interests && Array.isArray(t.interests)) {
              t.interests.forEach((intObj: any) => {
                if (intObj.name) interestNames.push(intObj.name);
              });
            }
            setTargeting(interestNames.join(", "));

            // ទាញយក Placements និងប្រអប់ធីកតូចៗទាំងអស់
            const pubPlatforms: string[] = t.publisher_platforms || [];
            const fbPos: string[] = t.facebook_positions || [];
            const igPos: string[] = t.instagram_positions || [];
            const msgPos: string[] = t.messenger_positions || [];
            const anPos: string[] = t.audience_network_positions || [];

            if (pubPlatforms.length > 0 || fbPos.length > 0 || igPos.length > 0) {
              setPlacementType("MANUAL");
              setPlatforms({
                facebook: pubPlatforms.includes('facebook'),
                instagram: pubPlatforms.includes('instagram'),
                audienceNetwork: pubPlatforms.includes('audience_network'),
                messenger: pubPlatforms.includes('messenger'),
                whatsapp: false,
                threads: false
              });

              setDetailedPlacements({
                fb_feed: fbPos.length === 0 || fbPos.includes('feed'),
                fb_profile: fbPos.includes('profile_feed'),
                ig_feed: igPos.includes('stream'),
                ig_profile: igPos.includes('profile_feed'),
                fb_marketplace: fbPos.includes('marketplace'),
                fb_right_col: fbPos.includes('right_hand_column'),
                ig_explore: igPos.includes('explore'),
                fb_business: false,
                threads_feed: false,
                fb_notifications: fbPos.includes('notification'),
                ig_stories: igPos.includes('story'),
                fb_stories: fbPos.includes('story'),
                msg_stories: msgPos.includes('story'),
                ig_reels: igPos.includes('reels'),
                fb_reels: fbPos.includes('facebook_reels'),
                wa_status: false,
                instream_reels: fbPos.includes('instream_video'),
                fb_reels_ads: fbPos.includes('facebook_reels_overlay'),
                fb_search: fbPos.includes('search'),
                ig_search: false,
                wa_messages: false,
                an_native: anPos.includes('classic'),
                an_rewarded: anPos.includes('rewarded_video')
              });
            } else {
              setPlacementType("ADVANTAGE");
            }

            if (t.device_platforms && Array.isArray(t.device_platforms)) {
              const hasMob = t.device_platforms.includes('mobile');
              const hasDesk = t.device_platforms.includes('desktop');
              if (hasMob && !hasDesk) setDeviceType("MOBILE");
              else if (!hasMob && hasDesk) setDeviceType("DESKTOP");
              else setDeviceType("ALL");
            }
          }
        }
      }

      // ៥. ទាញយកទិន្នន័យ Ad និង Post Creative ដើមមកបង្ហាញទាំងរូបភាព និងអត្ថបទ
      if (targetAdId) {
        const adRes = await fbGraphFetch(`${targetAdId}?fields=name,creative{id,effective_object_story_id,object_story_id,call_to_action_type,thumbnail_url,image_url,body}`);
        const adData = await adRes.json();
        if (!adData.error) {
          if (adData.name) setAdName(adData.name);
          if (adData.creative?.call_to_action_type) {
            setCallToAction(normalizeCallToAction(adData.creative.call_to_action_type));
          }

          const storyId = adData.creative?.effective_object_story_id || adData.creative?.object_story_id;
          if (storyId) {
            setSelectedPost(storyId);
            setDuplicatePostId(storyId);

            const storyPageId = storyId.includes('_') ? storyId.split('_')[0] : '';
            if (storyPageId) {
              setSelectedPage(storyPageId);
              const foundPage = pages.find(p => String(p.id) === storyPageId) || facebookPages.find(p => String(p.id) === storyPageId);
              if (foundPage?.name) setFbPageName(foundPage.name);
            }

            // បើ Post ដើមនោះមិនទាន់មានក្នុងបញ្ជី posts ត្រូវទាញរូបភាពនិងអត្ថបទមកបញ្ចូលភ្លាម ដើម្បីឱ្យលោត Preview 100%
            const existsInPosts = posts.some(p => String(p.id) === String(storyId));
            if (!existsInPosts) {
              try {
                const pRes = await fbGraphFetch(`${storyId}?fields=id,message,story,full_picture,created_time`);
                const pData = await pRes.json();
                if (pData && pData.id) {
                  setPosts(prev => [pData, ...prev.filter(p => p.id !== pData.id)]);
                } else {
                  setPosts(prev => [{
                    id: storyId,
                    message: adData.creative?.body || adData.name || `Post ID: ${storyId}`,
                    full_picture: adData.creative?.image_url || adData.creative?.thumbnail_url || ""
                  }, ...prev]);
                }
              } catch {
                // រក្សាទុក Fallback បើទាញមិនបាន
              }
            }
          }
        }
      }

      setFullEditContext({ campaignId: targetCampId, adsetId: targetAdsetId, adId: targetAdId });
      setIsFullEditModalOpen(true);

    } catch (err: any) {
      alert("❌ មិនអាចទាញយកទិន្នន័យដើមបានទេ: " + err.message);
    }
  };

  // 🌟 មុខងារពេលចុចប៊ូតុង យល់ព្រមរក្សាទុក (Save Changes) ទាំង ៣ ផ្នែក
  const handleExecuteFullEdit = async () => {
    setIsSavingFullEdit(true);
    try {
      const adAccountIdClean = (selectedAdAccount || localStorage.getItem('selectedAdAccount') || '').replace('act_', '');

      if (!isFbConnected || !adAccountIdClean) {
        throw new Error("សូម Connect Facebook និងជ្រើសរើស Ad Account ID ជាមុនសិន!");
      }

      // ១. កែប្រែ Campaign (Name & Budget បើគ្មាន Ad Set)
      if (fullEditContext.campaignId) {
        const campPayload: any = {
          campaignId: fullEditContext.campaignId,
          name: campaignName,
        };
        if (!fullEditContext.adsetId) {
          campPayload.budget = budget;
        }
        const campRes = await authFetch('/api/campaigns', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(campPayload)
        });
        const campData = await campRes.json().catch(() => ({}));
        if (!campRes.ok || campData?.success === false || campData?.error) {
          throw new Error(campData?.error || "បរាជ័យក្នុងការកែប្រែ Campaign!");
        }
      }

      // ២. កែប្រែ Ad Set (Name, Budget, Targeting & Placements)
      if (fullEditContext.adsetId) {
        const adsetRes = await authFetch('/api/adsets', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            adsetId: fullEditContext.adsetId,
            campaignId: fullEditContext.campaignId || undefined,
            name: adsetName,
            budget: budget,
            targetingConfig: {
              ageMin,
              ageMax,
              gender,
              targeting,
              placementType,
              deviceType,
              platforms,
              detailedPlacements
            }
          })
        });
        const adsetData = await adsetRes.json().catch(() => ({}));
        if (!adsetRes.ok || adsetData?.success === false || adsetData?.error) {
          throw new Error(adsetData?.error || "បរាជ័យក្នុងការកែប្រែ Ad Set!");
        }
      }

      // ៣. កែប្រែ Ad (Name & Post Creative)
      if (fullEditContext.adId) {
        let creativeIdToUse: string | null = null;
        const postToUse = selectedPost || duplicatePostId;

        if (postToUse) {
          const cleanPost = String(postToUse).trim();
          const parts = cleanPost.split('_');
          const postPageId = parts.length >= 2 && parts[0] ? parts[0].trim() : String(selectedPage || '').trim();
          const rawPostNumber = parts.length >= 2 && parts[1] ? parts[1].trim() : cleanPost;

          if (!postPageId || !rawPostNumber) {
            throw new Error("សូមជ្រើសរើស Facebook Page និង Post ឱ្យបានត្រឹមត្រូវ!");
          }

          const fullStoryId = `${postPageId}_${rawPostNumber}`;
          const normalizedCta = normalizeCallToAction(callToAction);

          const tryCreateEditCreative = async (payload: any) => {
            const r = await fbGraphFetch(`act_${adAccountIdClean}/adcreatives`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payload)
            });
            return await r.json();
          };

          let cData: any = null;
          if (normalizedCta && normalizedCta !== 'NO_BUTTON') {
            const ctaPayload = normalizedCta === 'SEND_MESSAGE'
              ? { type: 'SEND_MESSAGE', value: { app_destination: 'MESSENGER' } }
              : { type: normalizedCta };

            cData = await tryCreateEditCreative({
              name: `${adName || 'Ad'} - Creative ${Date.now()}`,
              object_story_id: fullStoryId,
              call_to_action: ctaPayload
            });
          }

          if (!cData?.id) {
            cData = await tryCreateEditCreative({
              name: `${adName || 'Ad'} - Creative ${Date.now()}`,
              object_story_id: fullStoryId
            });
          }

          if (!cData?.id) {
            const creativeErr = cData?.error?.error_user_msg || cData?.error?.message || "មិនអាចបង្កើត Ad Creative ថ្មីបានទេ!";
            throw new Error(`[Ad Creative Error]: ${creativeErr}`);
          }

          creativeIdToUse = String(cData.id);
        }

        const adUpdatePayload: any = { name: adName };
        if (creativeIdToUse) {
          adUpdatePayload.creative = { creative_id: creativeIdToUse };
        }

        const adUpdateRes = await fbGraphFetch(`${fullEditContext.adId}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(adUpdatePayload)
        });
        const adUpdateData = await adUpdateRes.json().catch(() => ({}));
        if (!adUpdateRes.ok || adUpdateData?.error) {
          const adErr = adUpdateData?.error?.error_user_msg || adUpdateData?.error?.message || "បរាជ័យក្នុងការកែប្រែ Ad!";
          throw new Error(`[Ad Update Error]: ${adErr}`);
        }
      }

      showToast("✅ បានរក្សាទុកការកែប្រែទាំង ៣ ផ្នែកដោយជោគជ័យ!", "success");
      setIsFullEditModalOpen(false);

      if (activeManageTab === 'CAMPAIGNS' && typeof fetchCampaigns === 'function') await fetchCampaigns();
      else if (activeManageTab === 'ADSETS' && typeof fetchAdsets === 'function') await fetchAdsets();
      else if (typeof fetchAds === 'function') await fetchAds();

    } catch (err: any) {
      alert("❌ បរាជ័យក្នុងការកែប្រែ: " + err.message);
    } finally {
      setIsSavingFullEdit(false);
    }
  };
  //////////////////////////////////////////////////////////

  // 🌟 មុខងារបើក Modal Duplicate សម្រាប់ Tab Ads
  const handleOpenAdDuplicateModal = async () => {
    if (!selectedAds || selectedAds.length === 0) {
      alert("⚠️ សូមធីក (Tick) ជ្រើសរើស Ad យ៉ាងហោចណាស់មួយពីក្នុងតារាង Ads ជាមុនសិន!");
      return;
    }

    const targetAdId = selectedAds[0];
    const targetAdData = adsList.find(a => a.id === targetAdId);

    if (!targetAdData) {
      alert("❌ រកមិនឃើញទិន្នន័យ Ad នេះទេ!");
      return;
    }

    setOriginalAdId(targetAdId);
    setDuplicateAdName(`${targetAdData.name || 'Ad'} - Copy`);

    // ទាញយកប្រភព Post ដើមមកទុកជាស្រេច
    const creativeId = targetAdData.creative?.effective_object_story_id || targetAdData.creative?.object_story_id;
    if (creativeId) {
      setDuplicatePostId(creativeId);
    }

    setIsSingleAdDuplicateModalOpen(true);
  };

  // 🌟 State សម្រាប់គ្រប់គ្រងផ្ទាំង Pop-up លុបដ៏ទំនើប (Unified Ultra-Modern Delete Modal)
  const [isCustomDeleteModalOpen, setIsCustomDeleteModalOpen] = useState(false);
  const [itemToDeleteData, setItemToDeleteData] = useState<{ 
    id?: string; 
    name?: string; 
    type?: 'CAMPAIGNS' | 'ADSETS' | 'ADS' | 'CAMPAIGN' | 'ADSET' | 'AD';
    typeLabel?: string;
    items?: Array<{ id: string; name: string }>;
  } | null>(null);
  const [isExecutingDelete, setIsExecutingDelete] = useState(false);

  // 🎯 State សម្រាប់គ្រប់គ្រង Smart Ad Rules Modal (ច្បាប់បិទ Ad ស្វ័យប្រវត្តិកុំឱ្យខាតលុយ)
  const [isSmartRulesModalOpen, setIsSmartRulesModalOpen] = useState(false);

  // 🧾 State សម្រាប់គ្រប់គ្រង Digital Invoice Modal របស់ Admin CRM
  const [isAdminInvoiceModalOpen, setIsAdminInvoiceModalOpen] = useState(false);
  const [selectedAdminInvoice, setSelectedAdminInvoice] = useState<InvoiceData | null>(null);

  const handleConfirmCustomDelete = async () => {
    if (!itemToDeleteData) return;
    setIsExecutingDelete(true);
    try {
      if (!isFbConnected) {
        showToast("⚠️ សូម Connect Facebook ជាមុនសិន!", "error");
        return;
      }

      // ប្រមូលបញ្ជី Items ទាំងអស់ដែលត្រូវលុប (ទោះលុប ១ ឬលុបច្រើន)
      const targetItems = itemToDeleteData.items && itemToDeleteData.items.length > 0
        ? itemToDeleteData.items
        : [{ id: itemToDeleteData.id!, name: itemToDeleteData.name || 'Item' }];

      const isCampaign = itemToDeleteData.type === 'CAMPAIGNS' || itemToDeleteData.type === 'CAMPAIGN';
      const isAdset = itemToDeleteData.type === 'ADSETS' || itemToDeleteData.type === 'ADSET';

      for (const item of targetItems) {
        if (isCampaign) {
          await authFetch(`/api/campaigns?id=${item.id}`, {
            method: 'DELETE',
          });
        } else {
          await fbGraphFetch(`${item.id}`, {
            method: 'DELETE',
          });
        }
      }

      const deletedIds = targetItems.map(i => String(i.id));
      const label = itemToDeleteData.typeLabel || (isCampaign ? 'Campaign' : isAdset ? 'Ad Set' : 'Ad');

      showToast(`✅ បានលុប ${label} ចំនួន ${targetItems.length} ដោយជោគជ័យ!`, "success");
      setIsCustomDeleteModalOpen(false);
      setItemToDeleteData(null);
      setIsDeleteSuccessModal(true);

      // Refresh ទិន្នន័យតាម Tab
      if (isCampaign) {
        setSelectedCampaigns(prev => prev.filter(id => !deletedIds.includes(String(id))));
        if (typeof fetchCampaigns === 'function') fetchCampaigns();
      } else if (isAdset) {
        setSelectedAdSets(prev => prev.filter(id => !deletedIds.includes(String(id))));
        if (typeof fetchAdsets === 'function') fetchAdsets();
      } else {
        setSelectedAds(prev => prev.filter(id => !deletedIds.includes(String(id))));
        if (typeof fetchAds === 'function') fetchAds();
      }
    } catch (err: any) {
      showToast("❌ បរាជ័យក្នុងការលុប: " + err.message, "error");
    } finally {
      setIsExecutingDelete(false);
    }
  };

  const [customAlert, setCustomAlert] = useState<{ title: string; message: string } | null>(null);

  const [editingAdSetEndTimeId, setEditingAdSetEndTimeId] = useState<string | null>(null);
  
  const [editingCampaignNameId, setEditingCampaignNameId] = useState<string | null>(null);
  const [editingAdSetNameId, setEditingAdSetNameId] = useState<string | null>(null);
  const [editingAdNameId, setEditingAdNameId] = useState<string | null>(null);

  const [editingBudgetId, setEditingBudgetId] = useState<string | null>(null);
  const [editingAdSetBudgetId, setEditingAdSetBudgetId] = useState<string | null>(null);
  const [highlightedCampaignId, setHighlightedCampaignId] = useState<string | null>(null);

  // 🌟 ឆែកមើលថាតើ User ដែលកំពុង Login ជា Admin ដែរឬត់? (ប្តូរ Email នេះជា Email ផ្ទាល់ខ្លួនរបស់បង)
  const ADMIN_EMAIL = "sengsoveasna93@gmail.com"; 
  const [isAdmin, setIsAdmin] = useState(false);

  const [loggedInEmail, setLoggedInEmail] = useState<string>('');

  useEffect(() => {
    const checkAdminRole = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (user?.email) {
        setLoggedInEmail(user.email);
      }
      if (user && String(user.email || '').trim().toLowerCase() === ADMIN_EMAIL) {
        setIsAdmin(true);
      } else {
        setIsAdmin(false);
      }
    };
    checkAdminRole();
  }, []);

  const [activePreviewAdId, setActivePreviewAdId] = useState<string | null>(null);
  
  const fetchClientExpiry = useCallback(async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user || !user.email) return;

      const res = await authFetch('/api/client/me');
      const json = await res.json();
      const data = json.subscription;

      if (data) {
        setClientSubStatus(data.status || null);
      }
      if (data && data.expiry_date) {
        const today = new Date();
        const expiry = new Date(data.expiry_date);
        const diffTime = expiry.getTime() - today.getTime();
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
        setClientExpiryDaysLeft(diffDays);
      }
    } catch (e) {}
  }, []);

  useEffect(() => {
    fetchClientExpiry();
  }, [fetchClientExpiry]);

  // 🌟 Helper បង្ហាញស្ថានភាព Delivery ពិតប្រាកដពី Facebook (ការពារកុំឱ្យលោត ACTIVE ពេល FB កំពុង Review ឬ Processing)
  const renderDeliveryBadge = (rawStatus?: string | null) => {
    const status = String(rawStatus || "").toUpperCase().trim();
    if (status.includes('CAMPAIGN_OFF') || status.includes('CAMPAIGN OFF') || status === 'CAMPAIGN_PAUSED') {
      return (
        <span className="flex items-center gap-1.5 font-medium text-slate-400 dark:text-slate-400">
          <span className="w-2 h-2 rounded-full bg-slate-400"></span> Campaign off
        </span>
      );
    }
    if (status === 'ADSET_PAUSED') {
      return (
        <span className="flex items-center gap-1.5 font-medium text-slate-400 dark:text-slate-400">
          <span className="w-2 h-2 rounded-full bg-slate-400"></span> Ad set off
        </span>
      );
    }
    if (status === 'IN_PROCESS') {
      return (
        <span className="flex items-center gap-1.5 font-semibold text-amber-500">
          <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse"></span> Processing (កំពុងរៀបចំ)
        </span>
      );
    }
    if (status.includes('REVIEW') || status === 'PREAPPROVED' || status === 'PENDING' || status === 'PENDING_REVIEW') {
      return (
        <span className="flex items-center gap-1.5 font-semibold text-amber-500">
          <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse"></span> In review (កំពុងត្រួតពិនិត្យ)
        </span>
      );
    }
    if (status.includes('PENDING')) {
      return (
        <span className="flex items-center gap-1.5 font-semibold text-amber-600">
          <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse"></span> {status.replace(/_/g, ' ')}
        </span>
      );
    }
    if (status === 'DISAPPROVED' || status === 'WITH_ISSUES') {
      return (
        <span className="flex items-center gap-1.5 font-semibold text-red-500">
          <span className="w-2 h-2 rounded-full bg-red-500"></span> {status === 'DISAPPROVED' ? 'Disapproved (បដិសេធ)' : 'With issues (មានបញ្ហា)'}
        </span>
      );
    }
    if (status === 'ACTIVE') {
      return (
        <span className="flex items-center gap-1.5 font-medium text-[#31A24C]">
          <span className="w-2 h-2 rounded-full bg-[#31A24C]"></span> ACTIVE
        </span>
      );
    }
    if (status === 'PAUSED' || status === 'OFF') {
      return (
        <span className="flex items-center gap-1.5 font-medium text-slate-500">
          <span className="w-2 h-2 rounded-full bg-[#BCC0C4]"></span> Paused
        </span>
      );
    }
    return (
      <span className="flex items-center gap-1.5 font-medium text-slate-400">
        <span className="w-2 h-2 rounded-full bg-slate-400"></span> {status || 'UNKNOWN'}
      </span>
    );
  };

  // 🌟 Helper កំណត់ស្ថានភាពពិតរបស់ Campaign ដោយផ្អែកលើ Ads ខាងក្នុង (ប្រើជាមួយ Campaigns List)
  const resolveCampaignDeliveryStatus = (camp: any, fallbackAdsList: any[] = []): string => {
    const campEffective = String(camp?.effective_status || camp?.status || "").toUpperCase();
    if (campEffective === 'PAUSED' || campEffective === 'CAMPAIGN_PAUSED' || campEffective === 'ARCHIVED') {
      return campEffective;
    }

    const innerAds = camp?.ads?.data || [];
    const stateAds = fallbackAdsList.filter(ad => String(ad.campaign_id) === String(camp.id));
    const allAssociatedAds = [...stateAds, ...innerAds];

    if (allAssociatedAds.length === 0) {
      return campEffective;
    }

    const reviewingAd = allAssociatedAds.find((ad: any) => {
      const adStatus = String(ad.effective_status || ad.status || "").toUpperCase();
      return (
        adStatus.includes('REVIEW') ||
        adStatus.includes('PENDING') ||
        adStatus === 'IN_PROCESS' ||
        adStatus === 'PREAPPROVED'
      );
    });
    if (reviewingAd) {
      return String(reviewingAd.effective_status || reviewingAd.status || "").toUpperCase();
    }

    const hasActiveAd = allAssociatedAds.some((ad: any) => String(ad.effective_status || "").toUpperCase() === 'ACTIVE');
    if (!hasActiveAd) {
      const issueAd = allAssociatedAds.find((ad: any) => {
        const adStatus = String(ad.effective_status || "").toUpperCase();
        return adStatus === 'DISAPPROVED' || adStatus === 'WITH_ISSUES';
      });
      if (issueAd) return String(issueAd.effective_status).toUpperCase();
    }

    return campEffective;
  };

  // 🌟 Helper ផ្ទៀងផ្ទាត់ស្ថានភាព Ad Approved / Disapproved និងផ្ញើជូនដំណឹង Telegram
  const checkAdsReviewNotifications = useCallback((fetchedAds: any[]) => {
    if (!Array.isArray(fetchedAds) || fetchedAds.length === 0) return;

    const clientChatId = typeof window !== 'undefined' ? localStorage.getItem('client_telegram_chat_id') : null;
    const allowDisapproved = typeof window !== 'undefined' ? (localStorage.getItem('client_alert_disapproved') !== 'false') : true;
    const allowApproved = typeof window !== 'undefined' ? (localStorage.getItem('client_alert_approved') !== 'false') : true;
    const activeBotToken = typeof window !== 'undefined' ? (localStorage.getItem('system_telegram_bot_token') || undefined) : undefined;

    let pendingReviewAds: any[] = [];
    try {
      const storedPending = localStorage.getItem('pending_review_ads');
      if (storedPending) pendingReviewAds = JSON.parse(storedPending);
    } catch (e) {}

    let notifiedApprovedAds: string[] = [];
    try {
      const storedNotified = localStorage.getItem('notified_approved_ads');
      if (storedNotified) notifiedApprovedAds = JSON.parse(storedNotified);
    } catch (e) {}

    let pendingUpdated = false;

    fetchedAds.forEach((ad: any) => {
      const eff = String(ad.effective_status || '').toUpperCase();
      const cfgStatus = String(ad.status || '').toUpperCase();

      const isDisapproved = eff === 'DISAPPROVED' || cfgStatus === 'DISAPPROVED' || (ad.issues_info && ad.issues_info.length > 0);
      if (isDisapproved && !alertedAdsRef.current.has(ad.id)) {
        alertedAdsRef.current.add(ad.id);
        const alertPayload = {
          adName: ad.name,
          adId: ad.id,
          reason: ad.issues_info?.[0]?.error_summary || 'រំលោភលើគោលការណ៍ Ad Policy របស់ Facebook',
          recommendation: ad.issues_info?.[0]?.error_message || 'សូមពិនិត្យមើលពាក្យពេចន៍ក្នុង Caption ឬប្ដូររូបភាព'
        };

        if (clientChatId && allowDisapproved) {
          authFetch('/api/telegram', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'ad_disapproved', chatId: clientChatId, botToken: activeBotToken, payload: alertPayload })
          }).catch(() => {});
        }
        authFetch('/api/telegram', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'ad_disapproved', botToken: activeBotToken, payload: alertPayload })
        }).catch(() => {});
      }

      // ត្រូវផ្ទៀងផ្ទាត់ថា effective_status === 'ACTIVE' ពិតប្រាកដ (មិនមែនត្រឹម ad.status === 'ACTIVE' ខណៈកំពុង Pending Review ទេ)
      const isApproved = eff === 'ACTIVE' && cfgStatus === 'ACTIVE' && (!ad.issues_info || ad.issues_info.length === 0);
      const pendingMatch = pendingReviewAds.find((p: any) => String(p.id) === String(ad.id));

      if (isApproved && pendingMatch && !alertedApprovedAdsRef.current.has(String(ad.id)) && !notifiedApprovedAds.includes(String(ad.id))) {
        alertedApprovedAdsRef.current.add(String(ad.id));
        notifiedApprovedAds.push(String(ad.id));

        pendingReviewAds = pendingReviewAds.filter((p: any) => String(p.id) !== String(ad.id));
        pendingUpdated = true;

        const approvedPayload = {
          adName: ad.name || pendingMatch.adName || 'Ad',
          adId: String(ad.id),
          campaignName: pendingMatch.campaignName || '',
          pageName: pendingMatch.pageName || '',
          budget: pendingMatch.budget || '',
        };

        if (clientChatId && allowApproved) {
          authFetch('/api/telegram', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'ad_approved', chatId: clientChatId, botToken: activeBotToken, payload: approvedPayload })
          }).catch(() => {});
        }
        authFetch('/api/telegram', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'ad_approved', botToken: activeBotToken, payload: approvedPayload })
        }).catch(() => {});
      }
    });

    if (pendingUpdated) {
      try {
        localStorage.setItem('pending_review_ads', JSON.stringify(pendingReviewAds));
        localStorage.setItem('notified_approved_ads', JSON.stringify(notifiedApprovedAds.slice(-100)));
      } catch (e) {}
    }
  }, []);

  // 🌟 មុខងារកំណត់កម្រិត CPA พร้อม Tooltip ពេលเอา Mouse ដាក់លើ (Neon Pill Badges)
  const getCpaBadge = (cpa: number) => {
    let badgeConfig = {
      bg: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 shadow-[0_0_10px_rgba(16,185,129,0.15)]",
      dot: "bg-emerald-500 shadow-[0_0_8px_#10B981] animate-pulse",
      label: "Very Cheap (ល្អខ្លាំង)",
      action: "រក្សាលំនឹង ឬ បង្កើនថវិកា (Scale Budget) បន្ថែមព្រោះការផ្សាយពាណិជ្ជកម្មទាក់ទាញខ្លាំង។"
    };

    if (cpa > 0.50 && cpa <= 1.00) {
      badgeConfig = {
        bg: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 shadow-[0_0_10px_rgba(16,185,129,0.12)]",
        dot: "bg-emerald-500 shadow-[0_0_6px_#10B981]",
        label: "Good (ល្អ)",
        action: "ប្រសិទ្ធភាពការងារល្អប្រសើរ អាចបន្តដំណើរការយុទ្ធនាការនេះធម្មតា។"
      };
    } else if (cpa > 1.00 && cpa <= 2.00) {
      badgeConfig = {
        bg: "bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/30 shadow-[0_0_10px_rgba(14,165,233,0.15)]",
        dot: "bg-sky-500 shadow-[0_0_8px_#0EA5E9]",
        label: "Normal (មធ្យម)",
        action: "នៅអាចទទួលយកបាន ប៉ុន្តែគួរពិនិត្យមើលរូបភាព ឬអត្ថបទ (Copywriter) ក្រែងលោអាចកែច្នៃឱ្យទាក់ទាញជាងមុន។"
      };
    } else if (cpa > 2.00 && cpa <= 5.00) {
      badgeConfig = {
        bg: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30 shadow-[0_0_10px_rgba(245,158,11,0.15)]",
        dot: "bg-amber-500 shadow-[0_0_8px_#F59E0B]",
        label: "Elevated (ថ្លៃបន្តិច)",
        action: "ចំណាយដើមទុនច្រើន ប៉ុន្តែទទួលបានលទ្ធផលតិច គួរផ្អាកសិន ឬកែសម្រួល Targeting ។"
      };
    } else if (cpa > 5.00) {
      badgeConfig = {
        bg: "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/30 shadow-[0_0_12px_rgba(244,63,94,0.2)]",
        dot: "bg-rose-500 shadow-[0_0_8px_#F43F5E] animate-ping",
        label: "High / Critical (ថ្លៃខ្លាំង)",
        action: "ត្រូវផ្អាក (Pause) ជាបន្ទាន់! បើមិនដូច្នេះទេ នឹងខាតលុយឥតប្រយោជន៍ ហើយត្រូវប្រើ AI Copywriter សរសេរ Content ថ្មី ឬប្ដូរម៉ូដមកសាកល្បងម្ដងទៀត។"
      };
    }

    return (
      <div className="relative group inline-block">
        {/* Badge Pill */}
        <span className={`px-2.5 py-1 rounded-full text-[11px] font-black border flex items-center gap-1.5 w-max cursor-pointer transition-all duration-200 hover:scale-105 backdrop-blur-xs ${badgeConfig.bg}`}>
          <span className={`w-2 h-2 rounded-full ${badgeConfig.dot}`}></span>
          <span>{badgeConfig.label}</span>
        </span>

        {/* 🌟 Tooltip Box នឹងលោតបង្ហាញពេលเอา Mouse ដាក់លើយ៉ាងស្អាត */}
        <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 hidden group-hover:flex flex-col w-[260px] p-3 text-xs text-white bg-slate-900/95 backdrop-blur-md rounded-xl shadow-2xl border border-slate-700 z-50 pointer-events-none animate-in fade-in zoom-in-95 duration-150">
          <div className="font-bold text-amber-400 mb-1 flex items-center gap-1">
            <span>💡</span> យោបល់ណែនាំសម្រាប់អ្នកគ្រប់គ្រង៖
          </div>
          <p className="leading-relaxed text-slate-200 font-normal">
            {badgeConfig.action}
          </p>
          {/* Triangle Pointer */}
          <div className="absolute top-full left-1/2 -translate-x-1/2 -mt-[1px] border-solid border-t-slate-900 border-t-8 border-x-transparent border-x-8 border-b-0"></div>
        </div>
      </div>
    );
  };

  const [clientExpiryDaysLeft, setClientExpiryDaysLeft] = useState<number | null>(null);
  const [clientSubStatus, setClientSubStatus] = useState<string | null>(null);
  const isExpiredClient = !isAdmin && clientExpiryDaysLeft !== null && clientExpiryDaysLeft < 0;
  const isPendingClient = !isAdmin && clientSubStatus === 'pending';
  const isViewOnlyLocked = isExpiredClient || isPendingClient;
  const [isExpiryBannerDismissed, setIsExpiryBannerDismissed] = useState<boolean>(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const dismissedAt = Number(localStorage.getItem('expiry_banner_dismissed_at') || 0);
    const fiveHoursMs = 5 * 60 * 60 * 1000;
    if (dismissedAt && Date.now() - dismissedAt < fiveHoursMs) {
      setIsExpiryBannerDismissed(true);
    }
  }, []);

  // 🌟 (សុវត្ថិភាព) ឈប់ទទួល ?token= ពី URL Query String ដើម្បីការពារ Token Injection / Session Fixation
  // Facebook OAuth Callback ប្រើតែ URL Fragment (#fb_token=) ខាងក្រោមប៉ុណ្ណោះ។

  // 🌟 State និង Function សម្រាប់ទាញយក និង Upload Admin QR Code
  const [adminQrUrl, setAdminQrUrl] = useState("");

  const fetchAdminQR = async () => {
    try {
      const res = await authFetch('/api/admin/qr');
      const json = await res.json();
      if (json.success && json.bank_qr_url) {
        setAdminQrUrl(json.bank_qr_url);
      }
    } catch (e) {
      console.error("Error fetching admin QR:", e);
    }
  };

  useEffect(() => {
    fetchAdminQR();
  }, []);

  const handleUploadAdminQR = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const formData = new FormData();
      formData.append('qrFile', file);
      const res = await authFetch('/api/admin/qr', {
        method: 'POST',
        body: formData,
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Upload failed');

      showToast("✅ បានអាប់ឡូដ QR Code ថ្មីដោយជោគជ័យ!", "success");
      fetchAdminQR();
    } catch (err: any) {
      alert("❌ បរាជ័យក្នុងការ Upload: " + err.message);
    }
  };
  // 🌟 State សម្រាប់ເກັບបញ្ជី Facebook Pages របស់អ្នកប្រើប្រាស់
  const [facebookPages, setFacebookPages] = useState<any[]>([]);

  // 🌟 Function សម្រាប់ទាញយក Facebook Pages គ្រប់ប្រភពទាំងអស់ (Parallel + 10-min Cache)
  const fetchFacebookPages = async (token: string, forceRefresh = false) => {
    try {
      const CACHE_KEY = "cached_fb_pages_v1";
      const CACHE_TTL_MS = 10 * 60 * 1000; // 10 នាទី
      const tokenKey = token.slice(-12);

      const applyPages = (uniquePages: any[]) => {
        if (uniquePages.length === 0) return;
        setFacebookPages(uniquePages);
        setPages(uniquePages);

        const savedPageId = localStorage.getItem("selectedPage");
        const targetPage = (savedPageId && uniquePages.find((p: any) => p.id === savedPageId)) || uniquePages[0];
        if (targetPage) {
          setSelectedPage(targetPage.id);
          localStorage.setItem("selectedPage", targetPage.id);
          setFbPageName(targetPage.name);
          localStorage.setItem("fbPageName", targetPage.name);
        }
      };

      // ⚡ 0. FAST CACHE: បើមាន cache ក្នុង 10 នាទីចុងក្រោយ ប្រើភ្លាមៗមិនបាច់ហៅ Facebook ដដែលៗ
      if (!forceRefresh && typeof window !== "undefined") {
        try {
          const rawCache = localStorage.getItem(CACHE_KEY);
          if (rawCache) {
            const parsed = JSON.parse(rawCache);
            if (
              parsed &&
              parsed.tokenKey === tokenKey &&
              Array.isArray(parsed.pages) &&
              parsed.pages.length > 0 &&
              Date.now() - Number(parsed.timestamp || 0) < CACHE_TTL_MS
            ) {
              applyPages(parsed.pages);
              return;
            }
          }
        } catch {}
      }

      let allPages: any[] = [];

      // ១. ទាញ /me/accounts, /me/businesses, និង /me/adaccounts?fields=promote_pages តាម Server Proxy (គ្មាន Token លើ Browser)
      const [accountsRes, bmRes, adAccRes] = await Promise.allSettled([
        fbGraphFetch(`me/accounts?fields=id,name,picture{url}&limit=100`).then(r => r.json()),
        fbGraphFetch(`me/businesses?limit=25`).then(r => r.json()),
        fbGraphFetch(`me/adaccounts?fields=promote_pages{id,name,picture{url}}&limit=50`).then(r => r.json()),
      ]);

      if (accountsRes.status === "fulfilled" && accountsRes.value?.data) {
        allPages = [...allPages, ...accountsRes.value.data];
      }

      // ២. ទាញ owned_pages & client_pages ពី Business Managers ទាំងអស់ស្របគ្នា (Promise.allSettled)
      if (bmRes.status === "fulfilled" && Array.isArray(bmRes.value?.data) && bmRes.value.data.length > 0) {
        const bmRequests = bmRes.value.data.flatMap((bm: any) => [
          fbGraphFetch(`${bm.id}/owned_pages?fields=id,name,picture{url}&limit=100`).then(r => r.json()),
          fbGraphFetch(`${bm.id}/client_pages?fields=id,name,picture{url}&limit=100`).then(r => r.json()),
        ]);
        const bmResults = await Promise.allSettled(bmRequests);
        for (const result of bmResults) {
          if (result.status === "fulfilled" && Array.isArray(result.value?.data)) {
            allPages = [...allPages, ...result.value.data];
          }
        }
      }

      // ៣. បន្ថែម promote_pages ពី Ad Accounts
      if (adAccRes.status === "fulfilled" && Array.isArray(adAccRes.value?.data)) {
        for (const acc of adAccRes.value.data) {
          if (acc.promote_pages?.data) {
            allPages = [...allPages, ...acc.promote_pages.data];
          }
        }
      }

      // ៤. ច្រោះយកតែផេកមិនជាន់គ្នា និងរក្សាទុកផេកណាដែលមាន access_token ពេញលេញ
      const pageMap = new Map();
      for (const p of allPages) {
        if (!p || !p.id) continue;
        const existing = pageMap.get(p.id);
        if (!existing || (!existing.access_token && p.access_token)) {
          pageMap.set(p.id, p);
        }
      }
      const uniquePages = Array.from(pageMap.values());

      if (uniquePages.length > 0) {
        applyPages(uniquePages);
        try {
          localStorage.setItem(
            CACHE_KEY,
            JSON.stringify({ tokenKey, timestamp: Date.now(), pages: uniquePages })
          );
        } catch {}
      }
    } catch (err) {
      console.error("Error fetching all Facebook pages:", err);
    }
  };

  // 🌟 ប្រកាស State សម្រាប់ Pop-up កែប្រែប្រាក់ចំណូលសរុប
  const [isRevenueModalOpen, setIsRevenueModalOpen] = useState(false);
  const [isRevenueHistoryOpen, setIsRevenueHistoryOpen] = useState(false);
  const [customRevenueInput, setCustomRevenueInput] = useState("");
  
  // 🌟 បន្ថែម State សម្រាប់គ្រប់គ្រង Page Menu Dropdown
  const [isPageMenuOpen, setIsPageMenuOpen] = useState(false);

  // 🌟 States សម្រាប់ Modal Confirm លុបយុទ្ធនាការ
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isDeleteSuccessModal, setIsDeleteSuccessModal] = useState(false);

  const [autoFillInput, setAutoFillInput] = useState("");
  const [isAutoFilling, setIsAutoFilling] = useState(false);

  const [showConversationSection, setShowConversationSection] = useState(false);
  const [presetModalOpen, setPresetModalOpen] = useState<'none' | 'photo' | 'video'>('none');
  const [isResetModalOpen, setIsResetModalOpen] = useState(false);

  // 🌟 State សម្រាប់គ្រប់គ្រង Custom Error Modal និង Link ទៅ Ads Manager
  const [customError, setCustomError] = useState<string | null>(null);
  const [errorActionUrl, setErrorActionUrl] = useState<string | null>(null);

  // 🌟 State និង Function សម្រាប់ AI Audit ព្រមទាំង Speaker (Text-to-Speech)
  const [isAuditModalOpen, setIsAuditModalOpen] = useState(false);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditResult, setAuditResult] = useState<any>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);

  // 🌟 States បន្ថែមសម្រាប់ Duplicate Ad พร้อม Popup ជ្រើសរើស Post ស្អាត
  const [isAdDuplicateModalOpen, setIsAdDuplicateModalOpen] = useState(false);
  const [targetAdToDuplicate, setTargetAdToDuplicate] = useState<any>(null);
  const [selectedDuplicatePostId, setSelectedDuplicatePostId] = useState("");
  const [isExecutingAdDuplicate, setIsExecutingAdDuplicate] = useState(false);

  const [isSingleAdDuplicateModalOpen, setIsSingleAdDuplicateModalOpen] = useState(false);


  // 🌟 State សម្រាប់ទប់ស្កាត់ការចុចញាប់ពេក (Cooldown / Throttling)
  const [isAuditCoolingDown, setIsAuditCoolingDown] = useState(false);

  const handleAiAudit = async (adItem: any) => {
    // 👇 ថែមលក្ខខណ្ឌថ្មីនេះចូលនៅជួរទី 851
    if (!canUseAiAudit) {
      alert("⚠️ លោកអ្នកបានប្រើប្រាស់មុខងារ AI Audit រួចហើយសម្រាប់ថ្ងៃនេះ។ សូមសាកល្បងម្ដងទៀតនៅថ្ងៃស្អែក!");
      return;
    }
    // បើកំពុងជាប់ Lock មិនទាន់គ្រប់ពេល ឱ្យវាប្រាប់សិនដើម្បីការពារ Error 429
    if (isAuditCoolingDown) {
      alert("⏳ សូមស្ងប់ចិត្តបន្តិច! ប្រព័ន្ធកំពុងសម្រាករំពេចដើម្បីការពារការកកស្ទះ AI (Rate Limit)។ សូមរង់ចាំប្រហែល ១០ វិនាទីសិន។");
      return;
    }

    setIsAuditModalOpen(true);
    setAuditLoading(true);
    setAuditResult(null);
    if (typeof stopKhmerSpeech === 'function') stopKhmerSpeech();

    // 🌟 ១. ទាញយកទិន្នន័យពី Facebook ឱ្យដូចគ្នាបេះបិទ ១០០% ជាមួយតារាង Ads
    const ins = adItem.insights && adItem.insights.data && adItem.insights.data.length > 0 ? adItem.insights.data[0] : null;
    const spendNum = Number(ins?.spend || 0);
    const spend = spendNum.toFixed(2);
    const impressions = Number(ins?.impressions || 0);
    const reach = Number(ins?.reach || 0);

    // ប្រើប្រាស់អនុគមន៍ getResults ដូចក្នុងតារាង ដើម្បីចាប់យកចំនួនឆាតពិតប្រាកដ (មិនច្រឡំជាមួយ Link Click)
    const parentCamp = campaignsList.find(c => c.id === (adItem.campaign_id || selectedCampaigns[0])) || campaignsList[0];
    const objective = parentCamp?.objective || 'OUTCOME_ENGAGEMENT';
    const rawResults = getResults(ins, objective);
    const results = rawResults !== "-" ? Number(rawResults) : 0;

    // គណនា CTR ពីចំនួន Click ឬ Results និងគណនា CPA ពិតប្រាកដដូចក្នុងតារាង
    const linkClickObj = ins?.actions?.find((a: any) => a.action_type === 'link_click');
    const clicksForCtr = linkClickObj ? Number(linkClickObj.value) : results;
    const ctr = impressions > 0 ? ((clicksForCtr / impressions) * 100).toFixed(2) : "0.00";
    const cpaNum = results > 0 ? (spendNum / results) : 0;
    const cpa = results > 0 ? cpaNum.toFixed(2) : "0.00";

    // 🌟 ២. កំណត់ចំណាត់ថ្នាក់ស្តង់ដារឱ្យត្រូវគ្នា ១០០% ជាមួយជួរឈរ "ការវាយតម្លៃ AI (CPA)" ក្នុងតារាង
    let standardStatusColor: 'green' | 'yellow' | 'red' = 'green';
    let standardTitle = '';
    let standardTierLabel = '';

    if (results === 0 && spendNum > 0) {
      standardStatusColor = 'red';
      standardTierLabel = 'អត់ល្អ (Critical - ចំណាយប្រាក់តែមិនទាន់មានលទ្ធផល)';
      standardTitle = `ចំណាយអស់ $${spend} តែមិនទាន់ទទួលបានឆាត (កម្រិតអត់ល្អ / Critical)`;
    } else if (results === 0 && spendNum === 0) {
      standardStatusColor = 'yellow';
      standardTierLabel = 'មិនទាន់មានទិន្នន័យគ្រប់គ្រាន់';
      standardTitle = `ប៉ុស្តិ៍នេះមិនទាន់មានការចំណាយ និងលទ្ធផលនៅឡើយទេ`;
    } else if (cpaNum <= 0.50) {
      standardStatusColor = 'green';
      standardTierLabel = 'ល្អខ្លាំង (Excellent - CPA ≤ $0.50)';
      standardTitle = `ថ្លៃដើមក្នុងមួយឆាត ($${cpa}) ស្ថិតក្នុងកម្រិតល្អខ្លាំង (Excellent)`;
    } else if (cpaNum <= 1.00) {
      standardStatusColor = 'green';
      standardTierLabel = 'ល្អ (Good - CPA $0.51 - $1.00)';
      standardTitle = `ថ្លៃដើមក្នុងមួយឆាត ($${cpa}) ស្ថិតក្នុងកម្រិតល្អ (Good)`;
    } else if (cpaNum <= 2.00) {
      standardStatusColor = 'yellow';
      standardTierLabel = 'មធ្យម (Average - CPA $1.01 - $2.00)';
      standardTitle = `ថ្លៃដើមក្នុងមួយឆាត ($${cpa}) ស្ថិតក្នុងកម្រិតមធ្យម (Average) គួរកែលម្អបន្ថែម`;
    } else if (cpaNum <= 5.00) {
      standardStatusColor = 'red';
      standardTierLabel = 'ខ្សោយ (Poor - CPA $2.01 - $5.00)';
      standardTitle = `ថ្លៃដើមក្នុងមួយឆាត ($${cpa}) ខ្ពស់ពេក ស្ថិតក្នុងកម្រិតខ្សោយ (Poor)`;
    } else {
      standardStatusColor = 'red';
      standardTierLabel = 'អត់ល្អ (Critical - CPA > $5.00)';
      standardTitle = `ថ្លៃដើមក្នុងមួយឆាត ($${cpa}) ថ្លៃខ្លាំង ស្ថិតក្នុងកម្រិតអត់ល្អ (Critical)`;
    }

    try {
      const res = await authFetch('/api/ai-audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          adName: `${adItem.name} [ការវាយតម្លៃស្តង់ដារតារាង៖ ${standardTierLabel}, ចំនួនឆាតពិតប្រាកដ៖ ${results}, ថ្លៃក្នុងមួយឆាត CPA៖ $${cpa}, ចំនួនអ្នកឃើញ Reach៖ ${reach}]`,
          spend,
          results,
          impressions,
          reach,
          ctr,
          cpa
        })
      });
      const data = await res.json();
      
      if (data.success && data.audit) {
        // 🌟 ៣. បង្ខំឱ្យពណ៌ (statusColor) និងចំណាត់ថ្នាក់ (title) ត្រូវគ្នា ១០០% ជាមួយតារាង Facebook
        setAuditResult({
          ...data.audit,
          statusColor: standardStatusColor,
          title: standardTitle
        });
        // 👇 ថែមកូដ ២ ជួរនេះចូល ដើម្បីកត់ចំណាំថាប្រើរួចហើយ ថ្ងៃនេះ
        localStorage.setItem('lastAiAuditDate', Date.now().toString());
        setCanUseAiAudit(false);

      } else {
        if (data.error && data.error.includes("429")) {
          alert("⚠️ AI ជាប់ដែនកំណត់ Free Tier មួយភ្លែត (Rate Limit)! សូមរង់ចាំ ១០ វិនាទីរួចចុចមើលម្ដងទៀត។");
        } else {
          alert("❌ AI Audit Error: " + data.error);
        }
        setIsAuditModalOpen(false);
      }
    } catch (err) {
      alert("❌ មានបញ្ហាតភ្ជាប់ទៅកាន់ AI Server!");
      setIsAuditModalOpen(false);
    }
    
    setAuditLoading(false);

    // 🌟 បង្កើត Cool-down ផ្អាករយៈពេល ១០ វិនាទី មិនឱ្យចុចញាប់ពេក
    setIsAuditCoolingDown(true);
    setTimeout(() => {
      setIsAuditCoolingDown(false);
    }, 10000);
  };
  

  // 🔊 មុខងារ AI Voice និយាយភាសាខ្មែរពិតប្រាកដ (បំបែកប្រយោគខ្លីៗ + អានតគ្នារលូន ១០០%)
  const ttsAudioRef = useRef<HTMLAudioElement | null>(null);
  const isSpeakingRef = useRef<boolean>(false);

  const stopKhmerSpeech = () => {
    isSpeakingRef.current = false;
    setIsSpeaking(false);
    if (ttsAudioRef.current) {
      ttsAudioRef.current.pause();
      ttsAudioRef.current.currentTime = 0;
      ttsAudioRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  };

  const speakKhmerText = (text: string) => {
    if (!text) return;

    // បើកំពុងនិយាយ ឱ្យវាឈប់ភ្លាមពេលចុចម្ដងទៀត
    if (isSpeakingRef.current || isSpeaking) {
      stopKhmerSpeech();
      return;
    }

    try {
      // ១. បន្ថែម meta no-referrer ដើម្បីកុំឱ្យ Google ប្លុកសំឡេងពេលហៅពី Browser
      if (typeof document !== "undefined" && !document.querySelector('meta[name="referrer"]')) {
        const meta = document.createElement("meta");
        meta.name = "referrer";
        meta.content = "no-referrer";
        document.head.appendChild(meta);
      }

      // ២. សម្អាតសញ្ញា Emoji និងតួអក្សរពិសេស ដើម្បីឱ្យអានភាសាខ្មែរបានរលូន
      const cleanText = text
        .replace(/[🤖📊💡🟢🟡🔴📌🔊✓✕*#_~`>]/g, " ")
        .replace(/\s+/g, " ")
        .trim();

      // ៣. បំបែកអត្ថបទវែងៗឱ្យទៅជាប្រយោគខ្លីៗ (ក្រោម ១៤០ តួអក្សរ) ដើម្បីអានតគ្នាไม่ដាច់
      const rawParts = cleanText.split(/(?<=[។!?.\n])\s*/);
      const chunks: string[] = [];
      let current = "";

      for (const part of rawParts) {
        if ((current + " " + part).trim().length <= 140) {
          current = (current + " " + part).trim();
        } else {
          if (current) chunks.push(current);
          if (part.length <= 140) {
            current = part.trim();
          } else {
            const words = part.split(" ");
            let sub = "";
            for (const w of words) {
              if ((sub + " " + w).trim().length <= 140) {
                sub = (sub + " " + w).trim();
              } else {
                if (sub) chunks.push(sub);
                sub = w;
              }
            }
            current = sub;
          }
        }
      }
      if (current) chunks.push(current);

      if (chunks.length === 0) return;

      isSpeakingRef.current = true;
      setIsSpeaking(true);

      // ៤. ចាក់សំឡេងភាសាខ្មែរតាមលំដាប់ប្រយោគនីមួយៗរហូតដល់ចប់
      let index = 0;
      const playNextChunk = () => {
        if (!isSpeakingRef.current || index >= chunks.length) {
          isSpeakingRef.current = false;
          setIsSpeaking(false);
          return;
        }

        const q = encodeURIComponent(chunks[index]);
        const audioUrl = `https://translate.googleapis.com/translate_tts?client=gtx&ie=UTF-8&tl=km&dt=t&q=${q}`;
        const audio = new Audio(audioUrl);
        ttsAudioRef.current = audio;

        audio.onended = () => {
          index++;
          playNextChunk();
        };

        audio.onerror = () => {
          const fallbackUrl = `https://translate.google.com/translate_tts?ie=UTF-8&q=${q}&tl=km&client=tw-ob`;
          const fallbackAudio = new Audio(fallbackUrl);
          ttsAudioRef.current = fallbackAudio;

          fallbackAudio.onended = () => {
            index++;
            playNextChunk();
          };
          fallbackAudio.onerror = () => {
            index++;
            playNextChunk();
          };
          fallbackAudio.play().catch(() => {
            isSpeakingRef.current = false;
            setIsSpeaking(false);
          });
        };

        audio.play().catch(() => {
          isSpeakingRef.current = false;
          setIsSpeaking(false);
        });
      };

      playNextChunk();
    } catch (e) {
      isSpeakingRef.current = false;
      setIsSpeaking(false);
    }
  };

  // 🔊 មុខងារ Auto-Play ពេល Pop-up ផ្ទាំងលោតមកដល់និយាយភ្លាមៗជាខ្មែរ និងបិទសំឡេងពេលបិទផ្ទាំង
  useEffect(() => {
    if (auditResult && isAuditModalOpen) {
      const fullText = `ចំណាត់ថ្នាក់ពាណិជ្ជកម្ម៖ ${auditResult.title}។ ការវិភាគស៊ីជម្រៅ៖ ${auditResult.analysis}។ យោបល់ណែនាំ៖ ${auditResult.recommendation}`;
      
      const timer = setTimeout(() => {
        speakKhmerText(fullText);
      }, 400);

      return () => {
        clearTimeout(timer);
        stopKhmerSpeech();
      };
    } else {
      stopKhmerSpeech();
    }
  }, [auditResult, isAuditModalOpen]);

  // 🔗 មុខងារ Connect Facebook (បន្ថែមសិទ្ធិ business_management និង HMAC Signed State ការពារការលួចភ្ជាប់)
  const handleFacebookConnect = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user || !user.email) {
      alert("សូមអភ័យទោស! លោកអ្នកត្រូវតែ Login ជាមុនសិន។");
      return window.location.href = '/login';
    }

    try {
      const res = await authFetch('/api/auth/facebook/url');
      const data = await res.json();
      if (!data.success || !data.url) {
        return alert("❌ មិនអាចបង្កើតតំណភ្ជាប់ Facebook បានទេ!");
      }
      const fbOAuthUrl = data.url;
      const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
      if (isMobile) {
        window.open(fbOAuthUrl, '_system') || (window.location.href = fbOAuthUrl);
      } else {
        window.location.href = fbOAuthUrl;
      }
    } catch {
      alert("❌ មានបញ្ហាតភ្ជាប់ទៅកាន់ Server!");
    }
  };

  // 🌟 មុខងារ AI Auto-Fill វិភាគ និងបំពេញទិន្នន័យទាំង Targeting & Placements ស្វ័យប្រវត្តិ ១០០%
  const handleAiAutoFill = async () => {
    if (!canUseAutoFill) {
      showToast("⚠️ លោកអ្នកបានប្រើប្រាស់មុខងារនេះរួចហើយសម្រាប់ថ្ងៃនេះ។ សូមសាកល្បងម្ដងទៀតនៅថ្ងៃស្អែក!", "error");
      return;
    }

    if (!autoFillInput.trim()) {
      showToast("⚠️ សូមវាយបញ្ចូលប្រភេទផលិតផល ឬសេវាកម្មជាមុនសិន!", "error");
      return;
    }

    setIsAutoFilling(true);
    try {
      const res = await authFetch('/api/ai-auto-fill', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ product: autoFillInput })
      });
      const data = await res.json();

      if (data.success && data.result) {
        const resData = data.result;

        // 1. បំពេញ Campaign, Ad Set & Ad Name
        if (resData.campaignName) saveParam("campaignName", resData.campaignName, setCampaignName);
        if (resData.adsetName) saveParam("adsetName", resData.adsetName, setAdsetName);
        const generatedAdName = resData.adName || `Ad - ${autoFillInput.trim().slice(0, 30)}`;
        saveParam("adName", generatedAdName, setAdName);

        // 2. កំណត់ Age & Gender
        if (resData.ageMin) saveParam("ageMin", String(resData.ageMin), setAgeMin);
        if (resData.ageMax) saveParam("ageMax", String(resData.ageMax), setAgeMax);
        if (resData.gender) saveParam("gender", resData.gender, setGender);

        // 3. បំពេញ Targeting Keywords (Interests) ស្វ័យប្រវត្តិ
        if (resData.targeting) {
          setTargeting(resData.targeting);
          localStorage.setItem("targeting", resData.targeting);
        }

        // 4. កំណត់ PlacementType ស្វ័យប្រវត្តិ
        if (resData.placementType) {
           const pType = resData.placementType.toLowerCase();
           if (pType === 'photo') {
              handleBoostPhotos(); 
           } else if (pType === 'video') {
              handleBoostVideos(); 
           } else {
              setPlacementType("MANUAL");
              localStorage.setItem("placementType", "MANUAL");
           }
        }

        // 👉👉 កត់ត្រាថាបានប្រើប្រាស់ថ្ងៃនេះ 👈👈
        localStorage.setItem('lastAiAutoFillDate', Date.now().toString());
        setCanUseAutoFill(false);

        showToast("✨ AI បានបំពេញការកំណត់ (Targeting & Placements) ជូនរួចរាល់ដោយជោគជ័យ!", "success");
      } else {
        showToast("❌ AI Auto-Fill Error: " + (data.error || "Unknown error"), "error");
      }
    } catch (err) {
      console.error(err);
      showToast("❌ មានបញ្ហាតភ្ជាប់ទៅកាន់ AI Server!", "error");
    }
    setIsAutoFilling(false);
  };

  // 🚪 មុខងារសម្រាប់ Logout ចេញពីប្រព័ន្ធទាំងស្រុង
  const handleLogout = async () => {
    if (!confirm('តើបងពិតជាចង់ Logout ចេញពីប្រព័ន្ធមែនទេ?')) return;
    
    try {
      await supabase.auth.signOut();
      localStorage.removeItem('fb_user_token');
      localStorage.removeItem('system_telegram_bot_token');
      localStorage.removeItem('client_telegram_chat_id');
      localStorage.removeItem('selectedPage');
      localStorage.removeItem('fbPageName');
      localStorage.removeItem('selectedAdAccount');
      localStorage.removeItem('cached_ad_accounts');
      localStorage.removeItem('cached_fb_pages');
      localStorage.removeItem('activeTab');
      localStorage.removeItem('remembered_password');
      localStorage.removeItem('remembered_email');
      localStorage.removeItem('remember_session_expiry');
      if (typeof document !== "undefined") {
        const secureAttr = window.location.protocol === 'https:' ? '; Secure' : '';
        document.cookie = `sb_remember_30d=; max-age=0; path=/; SameSite=Lax${secureAttr}`;
      }
      window.location.href = '/login';
    } catch (err) {
      console.error('Logout error:', err);
      window.location.href = '/login';
    }
  };

  // 🔐 Live Device Lock Guard: kick this device out automatically if another device is approved on Telegram
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let checking = false;

    const verifyDeviceStillTrusted = async () => {
      if (checking || document.visibilityState !== 'visible') return;
      checking = true;
      try {
        const res = await fetch('/api/auth/session', {
          method: 'GET',
          credentials: 'same-origin',
          cache: 'no-store',
        });
        if (res.status === 401) {
          const json = await res.json().catch(() => null);
          if (json?.deviceRevoked) {
            handleDeviceRevokedRedirect();
          }
        }
      } catch {
        // ignore transient network errors
      } finally {
        checking = false;
      }
    };

    const interval = setInterval(verifyDeviceStillTrusted, 15000);
    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') verifyDeviceStillTrusted();
    };
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);

    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
    };
  }, []);

  // 🌟 ប្រព័ន្ធគ្រប់គ្រង Session រយៈពេល ៣០ ថ្ងៃ (១ ខែ) ការពារកុំឱ្យលោតចេញ (Stay Logged In 30 Days)
  useEffect(() => {
    let isMounted = true;

    const verifyAndMaintainSession = async () => {
      try {
        // ០. បើអតិថិជនចុច Email Reset Password Link ហើយធ្លាក់មកទំព័រដើម ត្រូវបញ្ជូនទៅ /settings ឬ /login ភ្លាមៗ
        if (typeof window !== "undefined") {
          if (
            window.location.hash.includes("error_code=otp_expired") ||
            sessionStorage.getItem("sb_recovery_expired") === "1"
          ) {
            sessionStorage.removeItem("sb_recovery_expired");
            sessionStorage.removeItem("sb_recovery_mode");
            window.location.replace("/login?reset_error=expired");
            return;
          }
          if (
            window.location.hash.includes("type=recovery") ||
            sessionStorage.getItem("sb_recovery_mode") === "1"
          ) {
            // រក្សាទុកនៅលើ https://www.1clickboostads.com/ ផ្ទាល់ ដើម្បីបើកផ្ទាំង RecoveryPasswordModal ស្វ័យប្រវត្តិ
            await supabase.auth.getSession();
            return;
          }
        }

        // ១. ឆែកមើល Session ដំបូងតាមរយៈ Supabase Auth
        const { data: { session } } = await supabase.auth.getSession();
        if (session) {
          // ប្រសិនបើមាន Session ស្រាប់ -> ពន្យារយៈពេល 30 ថ្ងៃបន្ថែមទៀត
          const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
          localStorage.setItem("remember_session_expiry", String(Date.now() + thirtyDaysMs));
          return;
        }

        // ២. សម្អាត remembered_password ចាស់ចេញពី localStorage (ប្រើតែ Supabase Auth session ប៉ុណ្ណោះ)
        localStorage.removeItem("remembered_password");

        // ៣. ប្រសិនបើគ្មាន Supabase Session ពិតប្រាកដ ទើបបញ្ជូនទៅ Login
        if (isMounted) {
          window.location.href = '/login';
        }
      } catch (err) {
        console.warn("Auth check error:", err);
      }
    };

    verifyAndMaintainSession();

    // ៤. Silent Keep-Alive រៀងរាល់ ១០ នាទី ដើម្បីរក្សា Session និង Token ឱ្យនៅជាប់រហូតដល់ ១ ខែពេញ
    const keepAliveInterval = setInterval(async () => {
      try {
        await supabase.auth.getSession();
      } catch (e) {
        // silent
      }
    }, 10 * 60 * 1000);

    return () => {
      isMounted = false;
      clearInterval(keepAliveInterval);
    };
  }, []);

  const [adName, setAdName] = useState("");

  const [postSearchQuery, setPostSearchQuery] = useState("");
  const [postFilterType, setPostFilterType] = useState("Published posts");
  const [isPostFilterMenuOpen, setIsPostFilterMenuOpen] = useState(false);

  // 🌟 1. ប្រកាស State Tab ធំ ដោយអានពី LocalStorage ភ្លាមៗការពារកុំឱ្យកន្ត្រាក់
  const [activeTab, setActiveTab] = useState(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("activeTab") || "MANAGE";
    }
    return "MANAGE";
  });
  const [isMounted, setIsMounted] = useState(false);

  // 🌟 បន្ថែមទីនេះ៖ ការពារកុំឱ្យគាំង Blank Screen ពេល Refresh
  useEffect(() => {
    setIsMounted(true);
  }, []);

  // 🌟 ឆែកមើលការតភ្ជាប់ Facebook ពី Supabase Database (ការពារ Error JSON 100%)
  useEffect(() => {
    const checkSupabaseConnection = async () => {
      try {
        const res = await authFetch('/api/auth/facebook/get-account');
        const contentType = res.headers.get("content-type");

        if (contentType && contentType.includes("application/json")) {
          const result = await res.json();
          if (result.connected) {
            setIsFbConnected(true);
            
            // ✅ កែត្រង់នេះ៖ អានឈ្មោះពី localStorage សិន កុំឱ្យ Database ជាន់ពីលើ!
            const savedPageName = localStorage.getItem("fbPageName");
            if (!savedPageName && result.pageName) {
              setFbPageName(result.pageName);
            }

            if (result.adAccountId) {
              const savedAdAccount = localStorage.getItem("selectedAdAccount");
              if (!savedAdAccount) {
                 setSelectedAdAccount(result.adAccountId);
                 localStorage.setItem('selectedAdAccount', result.adAccountId);
              }
            }
          }
        }
      } catch (err) {
        console.error("Error checking Supabase connection:", err);
      }
    };
    checkSupabaseConnection();
  }, []);
  
  // 🌟 1. អាន Page ចុងក្រោយពី localStorage មកដាក់ជា Default ភ្លាមៗពេលបើកទំព័រ
  const [pages, setPages] = useState<any[]>([]);
  const [selectedPage, setSelectedPage] = useState(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("selectedPage") || "";
    }
    return "";
  });
  const [isFbConnected, setIsFbConnected] = useState(false);
  const [fbPageName, setFbPageName] = useState(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("fbPageName") || "";
    }
    return "";
  });

  const [userProfilePic, setUserProfilePic] = useState("");
  const fbBootstrappedTokenRef = useRef<string | null>(null);

  // 🌟 1. សម្អាត legacy fb_user_token ពី localStorage និងពិនិត្យ ?connected=true ក្រោយ Facebook OAuth Callback
  useEffect(() => {
    localStorage.removeItem('fb_user_token');
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('connected') === 'true') {
      setIsFbConnected(true);
      window.history.replaceState({}, document.title, window.location.pathname);
    }
    if (window.location.hash.includes('fb_token=')) {
      window.history.replaceState({}, document.title, window.location.pathname + window.location.search);
    }
  }, []);

  // 🌟 2. ទាញយក Profile, Ad Accounts, និង Pages តាម Server Proxy (គ្មាន Token លើ Browser)
  useEffect(() => {
    if (!isFbConnected) return;
    if (fbBootstrappedTokenRef.current === 'connected') return;
    fbBootstrappedTokenRef.current = 'connected';

    // 2a. User Profile Picture
    fbGraphFetch('me?fields=id,name,picture')
      .then(res => res.json())
      .then(data => {
        if (data.picture?.data?.url) {
          setUserProfilePic(data.picture.data.url);
        }
      })
      .catch(err => console.error("Error fetching user profile:", err));

    // 2b. Ad Accounts (មាន localStorage cache + Telegram alert រួចស្រេច)
    fetchAdAccounts();

    // 2c. Facebook Pages គ្រប់ប្រភព (Personal + BM + promote_pages)
    fetchFacebookPages('server');
  }, [isFbConnected]);

  // 🌟 3. មុខងារពេលចុចប្ដូរ Page ក្នុង Dropdown (ចងចាំទុកអចិន្ត្រៃយ៍ និងរក្សាទុកចូល Supabase តាមអ៊ីមែលអតិថិជន)
  const handlePageSelect = async (pageId: string) => {
    setSelectedPage(pageId);
    localStorage.setItem("selectedPage", pageId);
    
    const selectedObj = pages.find(p => p.id === pageId) || facebookPages.find(p => p.id === pageId);
    if (selectedObj) {
      setFbPageName(selectedObj.name);
      localStorage.setItem("fbPageName", selectedObj.name);

      const { data: { user } } = await supabase.auth.getUser();
      if (user?.email) {
        await authFetch('/api/client/me', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            page_id: selectedObj.id,
            page_name: selectedObj.name,
            linked_fb_page: selectedObj.name,
          })
        });
        if (isAdmin) fetchClients();
      }
    }
    setIsPageMenuOpen(false);
  };


  const [adsList, setAdsList] = useState<any[]>([]);
  const [loadingAds, setLoadingAds] = useState(false);
  const [adsetsList, setAdsetsList] = useState<any[]>([]);
  const [loadingAdsets, setLoadingAdsets] = useState(false);

  // 🌟 [មុខងារ handleTabChange - អនុញ្ញាតឱ្យមើលប្រវត្តិ Read-Only ពេលផុតកំណត់]
  const handleTabChange = (tabName: string) => {
    setActiveTab(tabName);
    if (typeof window !== "undefined") {
      localStorage.setItem("activeTab", tabName);
    }
    if (tabName === "MANAGE") {
      fetchCampaigns();
    }
  };

  // 🌟 States សម្រាប់មុខងារ Duplicate (មាន Pop-up ជ្រើសរើស Post)
  const [isDuplicateModalOpen, setIsDuplicateModalOpen] = useState(false);
  const [originalAdId, setOriginalAdId] = useState("");
  const [duplicateAdName, setDuplicateAdName] = useState("");
  const [duplicatePostId, setDuplicatePostId] = useState("");
  const [postSelectionContext, setPostSelectionContext] = useState<'create' | 'duplicate'>('create'); // ដើម្បីដឹងថាចុច Select Post ពីផ្ទាំងណា

  const [campaignsList, setCampaignsList] = useState<any[]>([]);
  const [loadingCampaigns, setLoadingCampaigns] = useState(false);

  // 🌟 States សម្រាប់មុខងារ Quick Edit (កែប្រែរហ័ស)
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isRestartModalOpen, setIsRestartModalOpen] = useState(false);
  const [editCampaignId, setEditCampaignId] = useState("");
  const [editCampaignName, setEditCampaignName] = useState("");
  const [editBudget, setEditBudget] = useState("");
  const [editStartDate, setEditStartDate] = useState('');
  const [editExpiryDate, setEditExpiryDate] = useState('');
  const [editEndDate, setEditEndDate] = useState("");
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  

  
  // កូដផ្ទាំង Loading
  const [isPublishing, setIsPublishing] = useState(false);

  // 🌟 fetchPostEngagement 
  const fetchPostEngagement = async (postId: string, _pageToken?: string) => {
    try {
      const pageIdFromPost = String(postId).includes('_') ? String(postId).split('_')[0] : selectedPage;
      const res = await fbGraphFetch(`${postId}?fields=likes.summary(true),comments.summary(true),shares`, {}, { pageTokenFor: pageIdFromPost || undefined });
      const data = await res.json();
      return {
        likes: data.likes?.summary?.total_count || 0,
        comments: data.comments?.summary?.total_count || 0,
        shares: data.shares?.count || 0
      };
    } catch (e) {
      return { likes: 0, comments: 0, shares: 0 };
    }
  };

  // 🌟 State សម្រាប់ Theme (យប់/ថ្ងៃ) និង Language (ខ្មែរ/អង់គ្លេស)
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [lang, setLang] = useState<'kh' | 'en'>('kh');
  const [isLangMenuOpen, setIsLangMenuOpen] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const savedLang = localStorage.getItem('app_lang');
    if (savedLang === 'en' || savedLang === 'kh') {
      setLang(savedLang);
    }
  }, []);

  const handleChangeLang = (newLang: 'kh' | 'en') => {
    setLang(newLang);
    if (typeof window !== 'undefined') {
      localStorage.setItem('app_lang', newLang);
    }
  };

  

  // 🚀 មុខងារ Duplicate ដោយប្រើប្រាស់ក្បួនទម្រង់ "បង្កើតថ្មី" (Boost Payload Structure) ធានាជោគជ័យ ១០០%
  const executeAdvancedCampaignDuplicate = async () => {
    setIsExecutingAdDuplicate(true);
    try {
      const clientToken = isFbConnected ? 'server' : '';
      const adAccountId = selectedAdAccount || localStorage.getItem('selectedAdAccount');

      if (!clientToken) {
        alert("⚠️ រកមិនឃើញ Token ទេ! សូម Connect Facebook ឡើងវិញ។");
        setIsExecutingAdDuplicate(false);
        return;
      }

      // 🌟 រៀបចំទិន្នន័យ Payload ឱ្យត្រូវបេះបិទទៅនឹងកូដពេលបង្កើតថ្មី (Publish Form)
      const duplicatePayload = {
        campaignName: campaignName || 'Duplicated Campaign',
        adsetName: adsetName || 'Duplicated Ad Set',
        adName: adName || 'Duplicated Ad',
        pageId: selectedPage,
        postUrl: selectedPost || duplicatePostId,
        objective: objective || 'ENGAGEMENT',
        conversionLocation: conversionLocation || 'MESSAGES',
        performanceGoal: performanceGoal || 'CONVERSATIONS',
        callToAction: callToAction || 'SEND_MESSAGE',
        ageMin: ageMin || '18',
        ageMax: ageMax || '65',
        gender: gender || 'ALL',
        location: location || 'CAMBODIA',
        targeting: targeting || '',
        placementType: placementType || 'ADVANTAGE',
        deviceType: deviceType || 'MOBILE',
        osType: osType || 'ALL',
        wifiOnly: wifiOnly,
        platforms: platforms,
        detailedPlacements: detailedPlacements,
        budgetType: budgetType || 'DAILY',
        budget: budget || '5',
        duration: duration || '5',
        startTime:
          useCustomScheduleDates && customStartDateTime && !Number.isNaN(new Date(customStartDateTime).getTime())
            ? new Date(customStartDateTime).toISOString()
            : undefined,
        endTime:
          useCustomScheduleDates && customEndDateTime && !Number.isNaN(new Date(customEndDateTime).getTime())
            ? new Date(customEndDateTime).toISOString()
            : undefined,
        scheduleEnabled,
        scheduleStartHour,
        scheduleEndHour,
        scheduleDays,
        scheduleGrid,
        access_token: clientToken,
        adAccountId: adAccountId
      };

      // 🌟 បាញ់សំណើទៅកាន់ API /api/boost (ដែលជាក្បួនបង្កើតថ្មីផ្ទាល់ ធានាមិនខកខានទាំង Campaign, Ad Set និង Ads)
      const response = await authFetch('/api/boost', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(duplicatePayload),
      });

      const data = await response.json();
      
      if (data.success) {
        showToast("✅ Duplicate Campaign (បង្កើតថ្មីដោយជោគជ័យ ១០០%)!", "success");
        setIsAdDuplicateModalOpen(false);
        setIsSuccessModal(true); // បង្ហាញផ្ទាំង Success Modal ស្អាត
        setActiveManageTab('CAMPAIGNS');
        fetchCampaigns(); // Refresh តារាងភ្លាមៗ

        // 🚀 ផ្ញើសារ Alert តាម Telegram ពេល Duplicate ជោគជ័យ
        try {
          const clientChatId = typeof window !== 'undefined' ? localStorage.getItem('client_telegram_chat_id') : null;
          const allowBoostAlert = typeof window !== 'undefined' ? (localStorage.getItem('client_alert_boost') !== 'false') : true;
          const activeBotToken = typeof window !== 'undefined' ? (localStorage.getItem('system_telegram_bot_token') || undefined) : undefined;
          
          if (data.adId) {
            let pendingAds: any[] = [];
            try {
              const storedPending = localStorage.getItem('pending_review_ads');
              if (storedPending) pendingAds = JSON.parse(storedPending);
            } catch (e) {}

            pendingAds.push({
              id: String(data.adId),
              campaignId: data.campaignId,
              campaignName: duplicatePayload.campaignName,
              adName: duplicatePayload.adName,
              budget: duplicatePayload.budget,
              createdAt: new Date().toISOString()
            });

            localStorage.setItem('pending_review_ads', JSON.stringify(pendingAds.slice(-50)));
          }

          const boostAlertPayload = {
            campaignName: duplicatePayload.campaignName,
            adName: duplicatePayload.adName,
            adId: data.adId ? String(data.adId) : undefined,
            budget: duplicatePayload.budget,
            budgetType: 'ថ្ងៃ (Daily)'
          };

          if (clientChatId && allowBoostAlert) {
            authFetch('/api/telegram', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ action: 'boost_success', chatId: clientChatId, botToken: activeBotToken, payload: boostAlertPayload })
            }).catch(() => {});
          }

          authFetch('/api/telegram', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'boost_success', botToken: activeBotToken, payload: boostAlertPayload })
          }).catch(() => {});
        } catch (tgErr) {
          console.error("Telegram Duplicate Notify Error:", tgErr);
        }
      } else {
        throw new Error(data.error || "Unknown error from API");
      }

    } catch (err: any) {
      alert("❌ បរាជ័យក្នុងការ Duplicate: " + err.message);
    } finally {
      setIsExecutingAdDuplicate(false);
    }
  };

  // យក variable នេះមកប្រើប្រាស់កន្លែងបង្ហាញអត្ថបទ
  const t = translations[lang];
  
  const [posts, setPosts] = useState<any[]>([]);


  // 📥 មុខងារទាញយក Posts ពី Facebook Page មកបង្ហាញក្នុង Modal
  const fetchPagePosts = async (pageIdToFetch: string) => {
    try {
      if (!isFbConnected || !pageIdToFetch) return;

      const res = await fbGraphFetch(`${pageIdToFetch}/posts?fields=id,message,story,full_picture,created_time`, {}, { pageTokenFor: pageIdToFetch });
      const data = await res.json();

      if (data.error) {
        console.error("Error fetching posts:", data.error.message);
        setPosts([]);
        return;
      }

      setPosts(data.data || []);
    } catch (err) {
      console.error("Failed to fetch posts:", err);
      setPosts([]);
    }
  };

  const [selectedPost, setSelectedPost] = useState("");
  const [isPostMenuOpen, setIsPostMenuOpen] = useState(false);
  const [fetchingPosts, setFetchingPosts] = useState(false);
  const [postsNextCursor, setPostsNextCursor] = useState<string | null>(null);
  const [loadingMorePosts, setLoadingMorePosts] = useState(false);
  const loadingMorePostsRef = useRef(false);
  const [loading, setLoading] = useState(false);
  const [isSuccessModal, setIsSuccessModal] = useState(false); // 🌟 បន្ថែម State សម្រាប់បង្ហាញផ្ទាំងជោគជ័យ និងប៊ូតុង OK
  
  // 🌟 State សម្រាប់រក្សាទុកទឹកប្រាក់ជំពាក់ និង Limit របស់ Ad Account នីមួយៗ
  const [billingInfo, setBillingInfo] = useState({ balance: 0, threshold: 10.00 });

  // 1. ប្រកាស State ធម្មតា (ការពារ Next.js Hydration Error)
  const [activeManageTab, setActiveManageTab] = useState("CAMPAIGNS");
  const [selectedAdAccount, setSelectedAdAccount] = useState(() => {
  if (typeof window !== "undefined") {
    // 🌟 ព្យាយាមអានយក ID ចុងក្រោយដែលបានរើសក្នុង localStorage មកប្រើភ្លាមៗ
    return localStorage.getItem("selectedAdAccount") || "1013142813637440";
  }
  return "1013142813637440";
});

  const [postIdHistory, setPostIdHistory] = useState<any[]>([]);

  // ឱ្យវាទាញយកទិន្នន័យពី localStorage ពេល Component ដំណើរការដំបូង
  useEffect(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem('post_id_history');
        if (saved) setPostIdHistory(JSON.parse(saved));
      } catch (e) {}
    }
  }, []);

  // 🌟 create-post
  const [isCreatePostOpen, setIsCreatePostOpen] = useState(false);
  const [newPostMessage, setNewPostMessage] = useState("");
  const [newPostImage, setNewPostImage] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>("");

  // 🌟 States សម្រាប់ Ad Account Dropdown
  const [isAccountMenuOpen, setIsAccountMenuOpen] = useState(false);
  
  const [adAccountsList, setAdAccountsList] = useState<any[]>([
    { account_id: "1013142813637440", name: "Personal Account" },
    { account_id: "1445624587438136", name: "Business Account" }
  ]);
  
  const fetchAdAccounts = async () => {
  // ⚡ 1. FAST CACHE: ឆែកមើល cached_ad_accounts ក្នុង localStorage មកប្រើភ្លាមៗក្នុង 0 វិនាទី
  if (typeof window !== "undefined") {
    try {
      const cachedAccounts = localStorage.getItem('cached_ad_accounts');
      if (cachedAccounts) {
        const parsed = JSON.parse(cachedAccounts);
        if (parsed && parsed.length > 0) setAdAccountsList(parsed);
      }
    } catch (e) {}
  }

  // ឆែកមើល ID ដែលបានជ្រើសរើសចុងក្រោយ
  const savedAccount = localStorage.getItem('selectedAdAccount');
  if (savedAccount) {
    setSelectedAdAccount(savedAccount.replace('act_', ''));
  }

  try {
    const response = await authFetch('/api/adaccounts');
    const data = await response.json();

    if (data.success && data.accounts) {
      setAdAccountsList(data.accounts);
      // 💾 រក្សាទុក Cache សម្រាប់បើកលើកក្រោយភ្លាមៗ
      localStorage.setItem('cached_ad_accounts', JSON.stringify(data.accounts));
      
      // 🤖 ឆែករក Ad Account ដែលជាប់បញ្ហាហិរញ្ញវត្ថុ/គាំងលុយ និងផ្ញើ Alert តាម Telegram (ជូន Client & Admin)
      const clientChatId = typeof window !== 'undefined' ? localStorage.getItem('client_telegram_chat_id') : null;
      const allowBilling = typeof window !== 'undefined' ? (localStorage.getItem('client_alert_billing') !== 'false') : true;
      const activeBotToken = typeof window !== 'undefined' ? (localStorage.getItem('system_telegram_bot_token') || undefined) : undefined;

      data.accounts.forEach((acc: any) => {
        if ((acc.account_status === 2 || acc.account_status === 3) && !alertedAccountsRef.current.has(acc.account_id)) {
          alertedAccountsRef.current.add(acc.account_id);
          const alertPayload = {
            accountName: acc.name,
            accountId: acc.account_id,
            errorDetail: acc.account_status === 3 ? 'Unsettled balance / គាំងកាត់លុយមិនបាន' : 'Disabled / Account ត្រូវ Facebook ផ្អាក'
          };
          
          // ផ្ញើទៅ Telegram ផ្ទាល់ខ្លួនរបស់ Client បើបានភ្ជាប់
          if (clientChatId && allowBilling) {
            authFetch('/api/telegram', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ action: 'payment_failed', chatId: clientChatId, botToken: activeBotToken, payload: alertPayload })
            }).catch(() => {});
          }

          // ផ្ញើជូន Admin
          authFetch('/api/telegram', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'payment_failed', botToken: activeBotToken, payload: alertPayload })
          }).catch(() => {});
        }
      });

      // 2. 🌟 ពិនិត្យមើល៖ បើក្នុង localStorage គ្មានតម្លៃទេ ទើបអនុញ្ញាតឱ្យយកអាទីមួយមកដាក់
      const currentSaved = localStorage.getItem('selectedAdAccount');
      if (!currentSaved && data.accounts.length > 0) {
        const firstAccountId = data.accounts[0].account_id.replace('act_', '');
        setSelectedAdAccount(firstAccountId);
        localStorage.setItem('selectedAdAccount', firstAccountId);
      }
    }
  } catch (error) {
    console.error("API Error:", error);
  }
};

  // 🌟 ទាញយកសោរពី Database ប៉ុន្តែ "ហាម" យកមកជាន់ពីលើ Ad Account ដែលបងកំពុងប្រើប្រាស់ផ្ទាល់
  useEffect(() => {
    const syncFacebookDataDirectly = async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;

        const res = await authFetch('/api/client/me');
        const json = await res.json();
        const data = json.subscription;

        if (data && (data.has_fb_connected || data.page_id)) {
          setIsFbConnected(Boolean(data.has_fb_connected));
          
          const localPageId = localStorage.getItem('selectedPage');
          if (!localPageId && data.page_id) {
             setSelectedPage(data.page_id);
             localStorage.setItem('selectedPage', data.page_id);
             if (data.page_name) {
               setFbPageName(data.page_name);
               localStorage.setItem('fbPageName', data.page_name);
             }
          }
        }
      } catch (err) {
        console.error("Cloud Sync Error:", err);
      }
    };

    syncFacebookDataDirectly();
  }, []);
  
  // 🌟 ឱ្យប្រអប់ Search ចាំ និងរក្សាទុកពាក្យចុងក្រោយជាប់ជានិច្ច ទោះ Refresh ក៏មិនបាត់
  const [interestQuery, setInterestQuery] = useState(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("interestQuery") || "";
    }
    return "";
  });
  const [interestResults, setInterestResults] = useState<any[]>([]);

  // 🌟 States សម្រាប់ Date Preset Dropdown
  const [isDateMenuOpen, setIsDateMenuOpen] = useState(false);
  const [selectedDatePreset, setSelectedDatePreset] = useState("last_30d");

  const [showAdvancedSettings, setShowAdvancedSettings] = useState(false);
  const [showPlacementsSection, setShowPlacementsSection] = useState(false);
  const [campaignName, setCampaignName] = useState("New Engagement Campaign");
  const [adsetName, setAdsetName] = useState("New Engagement Ad Set");

  const [objective, setObjective] = useState("ENGAGEMENT");
  const [conversionLocation, setConversionLocation] = useState("MESSAGES");
  const [performanceGoal, setPerformanceGoal] = useState("CONVERSATIONS");
  
  const [ageMin, setAgeMin] = useState("18");
  const [ageMax, setAgeMax] = useState("65");
  const [gender, setGender] = useState("ALL");
  const [location, setLocation] = useState("CAMBODIA");
  const [targeting, setTargeting] = useState(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("targeting") || "";
    }
    return "";
  });
  
  const [budgetType, setBudgetType] = useState("DAILY");
  const [budget, setBudget] = useState("5"); 
  const [duration, setDuration] = useState("5");
  const [useCustomScheduleDates, setUseCustomScheduleDates] = useState(false);
  const [customStartDateTime, setCustomStartDateTime] = useState("");
  const [customEndDateTime, setCustomEndDateTime] = useState("");
  const [scheduleEnabled, setScheduleEnabled] = useState(false);
  const [scheduleStartHour, setScheduleStartHour] = useState(6);
  const [scheduleEndHour, setScheduleEndHour] = useState(23);
  const [scheduleDays, setScheduleDays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [scheduleGrid, setScheduleGrid] = useState<boolean[][]>(() =>
    Array.from({ length: 7 }, () =>
      Array.from({ length: 24 }, (_, h) => h >= 6 && h < 23)
    )
  );
  const [gridDragState, setGridDragState] = useState<{ active: boolean; value: boolean }>({
    active: false,
    value: true,
  });

  const [placementType, setPlacementType] = useState(() => {
  if (typeof window !== "undefined") {
    return localStorage.getItem("placementType") || "ADVANTAGE";
  }
  return "ADVANTAGE";
  });
  const [deviceType, setDeviceType] = useState(() => {
  if (typeof window !== "undefined") {
    return localStorage.getItem("deviceType") || "MOBILE"; // បើអត់ទាន់មាន ដាក់ Mobile ជា Default តែម្ដង
  }
  return "MOBILE";
  });
  const [osType, setOsType] = useState("ALL");
  const [wifiOnly, setWifiOnly] = useState(false);
  
  const [showDevices, setShowDevices] = useState(true);
  const [showPlatforms, setShowPlatforms] = useState(true);
  const [showPlacementCtrls, setShowPlacementCtrls] = useState(true);

  // 🌟 States សម្រាប់ AI Copywriter
  const [aiInput, setAiInput] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResults, setAiResults] = useState<string[]>([]);

  // 🌟 State សម្រាប់ Enter Post ID
  const [isEnterPostIdModalOpen, setIsEnterPostIdModalOpen] = useState(false);
  const [manualPostId, setManualPostId] = useState("");
  const [isFetchingManualPost, setIsFetchingManualPost] = useState(false);
  const [manualPostError, setManualPostError] = useState("");

  // 🌟 State សម្រាប់ Real Switcher 
  const [previewMode, setPreviewMode] = useState("fb_feed");

  // 🌟 State សម្រាប់ Call to Action Button
  const normalizeCallToAction = (raw?: string | null): string => {
    const val = String(raw || "").toUpperCase().trim();
    if (!val || val === "MESSAGE_PAGE" || val === "SEND_MESSAGE" || val === "SEND_MSGS") return "SEND_MESSAGE";
    if (val === "LEARN_MORE") return "LEARN_MORE";
    if (val === "SHOP_NOW") return "SHOP_NOW";
    if (val === "NO_BUTTON") return "NO_BUTTON";
    return "SEND_MESSAGE";
  };
  const [callToAction, setCallToAction] = useState("SEND_MESSAGE");

  // 🌟 States បន្ថែមសម្រាប់ Conversations (Greeting & Interactive Chat)
  const [greetingType, setGreetingType] = useState('text');
  const [greetingMediaUrl, setGreetingMediaUrl] = useState('');
  const [chatHistory, setChatHistory] = useState<any[]>([]);
  const [isActionDropdownOpen, setIsActionDropdownOpen] = useState(false);
  const [selectedActionType, setSelectedActionType] = useState('Frequently asked questions');

  // 🌟 States សម្រាប់ Conversations
  const [templateTab, setTemplateTab] = useState("suggested");
  const [isEditingConversations, setIsEditingConversations] = useState(false);
  const [msgGreeting, setMsgGreeting] = useState("Hi Seng! Please let us know how we can help you.");
  const [msgQuestions, setMsgQuestions] = useState([
    { q: "What services do you offer?", a: "" },
    { q: "How much do your services cost?", a: "" },
    { q: "Can I book an appointment?", a: "" }
  ]);
  const [isSavingToFb, setIsSavingToFb] = useState(false);
  const [isPhoneEnabled, setIsPhoneEnabled] = useState(false);
  const [isFollowUpEnabled, setIsFollowUpEnabled] = useState(true);
  const [msgFollowUp, setMsgFollowUp] = useState("Hi Seng! We wanted to follow up. Do you have any questions?");
  const [msgTemplateName, setMsgTemplateName] = useState("Start conversations 08/29/26");
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);
  const [savedMsgTemplates, setSavedMsgTemplates] = useState<Array<{
    id: string;
    name: string;
    greeting: string;
    questions: Array<{ q: string; a: string }>;
    creativeId?: string;
    updatedAt: string;
  }>>(() => {
    if (typeof window !== "undefined") {
      try {
        const raw = localStorage.getItem("savedConversationTemplates");
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) return parsed;
        }
      } catch (e) {}
    }
    return [];
  });

  useEffect(() => {
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem("savedConversationTemplates", JSON.stringify(savedMsgTemplates));
      } catch (e) {}
    }
  }, [savedMsgTemplates]);

  // 🌟 ធ្វើឱ្យប្រព័ន្ធចងចាំ Campaign ដែលបានជ្រើសរើស (Tick) ទោះ Refresh ក៏មិនបាត់
  const [selectedCampaigns, setSelectedCampaigns] = useState<string[]>(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("selectedCampaigns");
      if (saved) try { return JSON.parse(saved); } catch(e) {}
    }
    return [];
  });

  useEffect(() => {
    if (typeof window !== "undefined") {
      localStorage.setItem("selectedCampaigns", JSON.stringify(selectedCampaigns));
    }
  }, [selectedCampaigns]);

  // 🌟 Master Memory Hook: រត់តែម្តងគត់ពេល Load Page ចប់ ដើម្បីចាក់សោរទិន្នន័យមិនឱ្យលោត
  useEffect(() => {
    if (typeof window !== "undefined") {
      // រក្សាទុក Tab (Ads, Adsets...)
      const savedTab = localStorage.getItem("activeManageTab");
      if (savedTab) setActiveManageTab(savedTab);

      // រក្សាទុក Ad Account ហើយកាត់ពាក្យ act_ ចេញជានិច្ចការពារ Error មិនស្គាល់គ្នា
      const savedAcc = localStorage.getItem("selectedAdAccount");
      if (savedAcc) {
         setSelectedAdAccount(savedAcc.replace('act_', ''));
      }
    }
  }, []);


  // 🌟 ធ្វើឱ្យប្រព័ន្ធចងចាំ Ads ដែលបានជ្រើសរើស (Tick) អចិន្ត្រៃយ៍ ទោះប្ដូរ Tab ក៏មិនបាត់
  const [selectedAds, setSelectedAds] = useState<string[]>(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("selectedAds");
      if (saved) try { return JSON.parse(saved); } catch(e) {}
    }
    return [];
  });

  useEffect(() => {
    if (typeof window !== "undefined") {
      localStorage.setItem("selectedAds", JSON.stringify(selectedAds));
    }
  }, [selectedAds]);

  // 🌟 ១. Auto-Load ទិន្នន័យ Draft ដែលធ្លាប់បានរក្សាទុកក្នុង LocalStorage ពេលបើកទំព័រដំបូង
  useEffect(() => {
    if (typeof window !== "undefined") {
      const savedDraft = localStorage.getItem('ads_manager_campaign_draft');
      if (savedDraft) {
        try {
          const parsed = JSON.parse(savedDraft);
          if (parsed.campaignName) setCampaignName(parsed.campaignName);
          if (parsed.adsetName) setAdsetName(parsed.adsetName);
          if (parsed.budget) setBudget(parsed.budget);
          if (parsed.duration) setDuration(parsed.duration);
          if (parsed.targeting) setTargeting(parsed.targeting);
        } catch (e) {
          console.error("Error loading draft:", e);
        }
      }
    }
  }, []);

  // 🌟 ២. Auto-Save Draft ស្វ័យប្រវត្តិរាល់ពេលដែលទិន្នន័យមានការផ្លាស់ប្តូរ
  useEffect(() => {
    if (typeof window !== "undefined") {
      const draftData = {
        campaignName,
        adsetName,
        budget,
        duration,
        targeting,
        updatedAt: new Date().toLocaleTimeString()
      };
      localStorage.setItem('ads_manager_campaign_draft', JSON.stringify(draftData));
    }
  }, [campaignName, adsetName, budget, duration, targeting]);

  // 🌟 State សម្រាប់បង្ហាញ Popup เตือน Client ពេលជិតផុតកំណត់សេវា (≤ 7 ថ្ងៃ)
  const [showExpiryAlertModal, setShowExpiryAlertModal] = useState(false);
  const [clientExpiryDaysLeftModal, setClientExpiryDaysLeftModal] = useState<number | null>(null);

  // 🌟 ឆែកមើលថ្ងៃផុតកំណត់របស់ Client ដែលកំពុង Login ដើម្បីបើក Popup ស្វ័យប្រវត្តិ
  useEffect(() => {
    const checkClientAlertModal = async () => {
      if (isAdmin) return; // បើជា Admin មិនបាច់លោត Popup นี้ទេ
      
      const { data: { user } } = await supabase.auth.getUser();
      if (!user || !user.email) return;

      const res = await authFetch('/api/client/me');
      const json = await res.json();
      const data = json.subscription;

      if (data && data.expiry_date) {
        const today = new Date();
        const expiry = new Date(data.expiry_date);
        const diffTime = expiry.getTime() - today.getTime();
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
        
        setClientExpiryDaysLeftModal(diffDays);

        // បើនៅសល់តិចជាង ឬស្មើ 7 ថ្ងៃ និងមិនទាន់ផុតកំណត់ ឬទើបផុត គឺលោត Popup เตือน
        if (diffDays <= 7) {
          setShowExpiryAlertModal(true);
        }

        // 🤖 បើនៅសល់ត្រឹមតែ ៣ ថ្ងៃ ឬតិចជាង ផ្ញើសាររំលឹកតាម Telegram ផ្ទាល់ខ្លួនរបស់ Client
        const clientChatId = localStorage.getItem('client_telegram_chat_id');
        const allowExpiry = localStorage.getItem('client_alert_expiry') !== 'false';
        const activeBotToken = localStorage.getItem('system_telegram_bot_token') || undefined;
        const todayDateStr = new Date().toISOString().slice(0, 10);
        const lastAlertedDate = localStorage.getItem('last_expiry_telegram_alert');

        if (diffDays <= 3 && diffDays > 0 && clientChatId && allowExpiry && lastAlertedDate !== todayDateStr) {
          localStorage.setItem('last_expiry_telegram_alert', todayDateStr);
          authFetch('/api/telegram', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'expiry_warning',
              chatId: clientChatId,
              botToken: activeBotToken,
              payload: {
                clientName: user.email?.split('@')[0] || 'អតិថិជន',
                daysLeft: diffDays,
                expiryDate: expiry.toLocaleDateString('km-KH'),
              }
            })
          }).catch(() => {});
        }
      }
    };
    checkClientAlertModal();
  }, [isAdmin]);

  

  // ១. ថែម State សម្រាប់មុខងារថ្មីនេះ (ដាក់ជិត State ចាស់ៗ)
  const [includeAdImages, setIncludeAdImages] = useState(true);
  const [adButtonText, setAdButtonText] = useState('Ask for availability');
  const [adAutoResponse, setAdAutoResponse] = useState("Thanks for your interest. We'll get back to you with availability of this product.");

  // 🌟 Save template ទុកក្នុង localStorage (Saved templates)
  const upsertSavedConversationTemplate = (creativeId?: string) => {
    const cleanName = (msgTemplateName || "").trim() || `Template ${new Date().toLocaleDateString()}`;
    const cleanQuestions = msgQuestions.map((item) => ({ q: String(item.q || ""), a: String(item.a || "") }));
    const templateId = editingTemplateId || `tpl_${Date.now()}`;
    const nextEntry = {
      id: templateId,
      name: cleanName,
      greeting: msgGreeting,
      questions: cleanQuestions,
      ...(creativeId ? { creativeId } : {}),
      updatedAt: new Date().toISOString(),
    };
    setSavedMsgTemplates((prev) => {
      const idx = prev.findIndex((t) => t.id === templateId);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], ...nextEntry };
        return copy;
      }
      return [nextEntry, ...prev];
    });
    setEditingTemplateId(templateId);
    return nextEntry;
  };

  const handleOpenCreateTemplate = () => {
    setEditingTemplateId(null);
    setMsgTemplateName(`Template ${savedMsgTemplates.length + 1}`);
    setMsgGreeting(lang === "kh" ? "សួស្តី! តើបងចង់សួរព័ត៌មានអំពីផលិតផលអ្វីដែរ?" : "Hi! How can we help you today?");
    setMsgQuestions([
      { q: lang === "kh" ? "តម្លៃប៉ុន្មាន?" : "How much does it cost?", a: "" },
      { q: lang === "kh" ? "មានស្តុកអត់?" : "Is this available?", a: "" },
      { q: lang === "kh" ? "សេវាដឹកជញ្ជូនប៉ុន្មាន?" : "How much is delivery?", a: "" },
    ]);
    setIsEditingConversations(true);
  };

  const handleApplySavedTemplate = (tpl: {
    id: string;
    name: string;
    greeting: string;
    questions: Array<{ q: string; a: string }>;
  }) => {
    setEditingTemplateId(tpl.id);
    setMsgTemplateName(tpl.name);
    setMsgGreeting(tpl.greeting);
    setMsgQuestions(
      Array.isArray(tpl.questions) && tpl.questions.length > 0
        ? tpl.questions
        : [{ q: "", a: "" }]
    );
    setTemplateTab("suggested");
  };

  const handleDeleteSavedTemplate = (id: string) => {
    setSavedMsgTemplates((prev) => prev.filter((t) => t.id !== id));
    if (editingTemplateId === id) setEditingTemplateId(null);
  };

  // Update Function Save ឱ្យប្រើ selectedAdAccount & selectedPage ពិត + Save ទុកក្នុង localStorage ជានិច្ច
  const handleSaveToFacebook = async () => {
    setIsSavingToFb(true);
    try {
      // 1) Save locally first so user never loses their template
      upsertSavedConversationTemplate();

      const realAdAccountId = String(selectedAdAccount || "").replace(/^act_/, "").trim();
      const realPageId = String(selectedPageData?.id || selectedPage || "").trim();

      if (!realAdAccountId || !realPageId) {
        alert(
          lang === "kh"
            ? "✅ បានរក្សាទុកក្នុង Saved templates រួចរាល់!\n⚠️ មិនទាន់បានបញ្ជូនទៅ Facebook ទេ ព្រោះបងមិនទាន់ជ្រើសរើស Ad Account ឬ Page។"
            : "✅ Saved to Saved templates!\n⚠️ Skipped Facebook sync because Ad Account or Page is not selected."
        );
        setIsEditingConversations(false);
        return;
      }

      const res = await authFetch('/api/create-ad-creative', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          adAccountId: realAdAccountId,
          pageId: realPageId,
          selectedPostId: selectedPost || "",
          pageAccessToken: selectedPageData?.access_token || "",
          greeting: msgGreeting,
          questions: msgQuestions,
          includeAdImages: includeAdImages,
          adButtonText: adButtonText,
          adAutoResponse: adAutoResponse
        })
      });

      const result = await res.json();
      if (result.success) {
        upsertSavedConversationTemplate(result.creative_id);
        alert(
          (lang === "kh"
            ? "✅ បានរក្សាទុកក្នុង Saved templates និងបញ្ជូនទៅ Facebook ជោគជ័យ!\n"
            : "✅ Saved locally & synced to Facebook Ads Manager!\n") +
            (result.message ? result.message + "\n" : "") +
            "Creative ID: " + result.creative_id
        );
        setIsEditingConversations(false);
      } else {
        alert(
          lang === "kh"
            ? `✅ បានរក្សាទុកក្នុង Saved templates ក្នុង browser រួចរាល់!\n⚠️ ប៉ុន្តែបញ្ជូនទៅ Facebook មិនជោគជ័យ៖ ${result.error || "Unknown error"}`
            : `✅ Saved locally in Saved templates!\n⚠️ Facebook sync failed: ${result.error || "Unknown error"}`
        );
        setIsEditingConversations(false);
      }
    } catch (error) {
      alert(
        lang === "kh"
          ? "✅ បានរក្សាទុកក្នុង Saved templates ក្នុង browser រួចរាល់!\n❌ មានបញ្ហាប្រព័ន្ធពេលភ្ជាប់ទៅ Facebook API។"
          : "✅ Saved locally in Saved templates!\n❌ Network error syncing to Facebook API."
      );
      setIsEditingConversations(false);
    } finally {
      setIsSavingToFb(false);
    }
  };

  // 🌟 State សម្រាប់ Post Selection ក្នុង Modal ថ្មី
  const [tempSelectedPost, setTempSelectedPost] = useState("");
  const [hoveredPostThumb, setHoveredPostThumb] = useState<{ post: any; x: number; y: number } | null>(null);

  const handleAddQuestion = () => {
    if (msgQuestions.length < 5) {
      setMsgQuestions([...msgQuestions, { q: "", a: "" }]);
    }
  };

  const handleRemoveQuestion = (index: number) => {
    const updated = msgQuestions.filter((_, i) => i !== index);
    setMsgQuestions(updated);
  };

  const handleQuestionChange = (index: number, value: string) => {
    const updated = [...msgQuestions];
    updated[index].q = value;
    setMsgQuestions(updated);
  };

  const handleAutoResponseChange = (index: number, value: string) => {
    const updated = [...msgQuestions];
    updated[index].a = value;
    setMsgQuestions(updated);
  };

  const [platforms, setPlatforms] = useState({
  facebook: true, 
  instagram: false, 
  audienceNetwork: false, 
  messenger: true, 
  whatsapp: false, 
  threads: false
});


  const [expandedPlacements, setExpandedPlacements] = useState({
    feeds: false, stories: false, instream: false, search: false, messages: false, apps: false
  });

  const [detailedPlacements, setDetailedPlacements] = useState({
  fb_feed: true, fb_profile: true, ig_feed: true, ig_profile: true, fb_marketplace: true, fb_right_col: true, ig_explore: true, fb_business: true, threads_feed: true, fb_notifications: true,
  ig_stories: true, fb_stories: true, msg_stories: true, ig_reels: true, fb_reels: true, wa_status: false,
  instream_reels: true, fb_reels_ads: true,
  fb_search: true, ig_search: true,
  wa_messages: false,
  an_native: true, an_rewarded: true
});

  const placementGroups: Record<string, string[]> = {
    feeds: ['fb_feed', 'fb_profile', 'ig_feed', 'ig_profile', 'fb_marketplace', 'fb_right_col', 'ig_explore', 'fb_notifications'],
    stories: ['ig_stories', 'fb_stories', 'msg_stories', 'ig_reels', 'fb_reels'],
    instream: ['instream_reels', 'fb_reels_ads'],
    search: ['fb_search'],
    apps: ['an_native', 'an_rewarded']
  };

  const isGroupChecked = (group: string) => {
    return placementGroups[group].some(key => (detailedPlacements as any)[key]);
  };

  const handleGroupToggle = (group: string, isChecked: boolean) => {
    const updates: any = {};
    placementGroups[group].forEach(key => {
      updates[key] = isChecked;
    });
    const newDetailed = { ...detailedPlacements, ...updates };
    setDetailedPlacements(newDetailed);
    localStorage.setItem("detailedPlacements", JSON.stringify(newDetailed));
  };

  const [sortField, setSortField] = useState<string>("name");
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');

  // 🌟 // 🌟 Helper Functions (កែបំបាត់ NaN)
  const formatCurrency = (cents: any) => {
    if (!cents || cents === "-" || isNaN(cents)) return "$0.00";
    return "$" + (Number(cents) / 100).toFixed(2);
  };
  const formatNumber = (num: any) => {
    if (!num || num === "-" || isNaN(num)) return "-";
    return Number(num).toLocaleString('en-US');
  };
  const getActiveDailyBudgetSummary = () => {
    let totalDailyBudgetCents = 0;
    let activeCount = 0;

    campaignsList.forEach((c: any) => {
      const campStatus = String(c.effective_status || c.status || "").toUpperCase();
      if (campStatus !== "ACTIVE") return;

      if (c.daily_budget && Number(c.daily_budget) > 0) {
        totalDailyBudgetCents += Number(c.daily_budget);
        activeCount += 1;
        return;
      }

      if (c.lifetime_budget) {
        return;
      }

      // ABO: យកថវិកាប្រចាំថ្ងៃពី Ad Sets ដែលកំពុង Active ក្នុង Campaign នេះ
      const stateAdsets = adsetsList.filter((a: any) => String(a.campaign_id) === String(c.id));
      const innerAdsets = stateAdsets.length > 0 ? stateAdsets : (c.adsets?.data || []);

      let campAdsetsDaily = 0;
      innerAdsets.forEach((as: any) => {
        const asStatus = String(as.effective_status || as.status || "").toUpperCase();
        if (asStatus === "ACTIVE" && as.daily_budget && Number(as.daily_budget) > 0) {
          campAdsetsDaily += Number(as.daily_budget);
        }
      });

      if (campAdsetsDaily > 0) {
        totalDailyBudgetCents += campAdsetsDaily;
        activeCount += 1;
      }
    });

    return { totalDailyBudgetCents, activeCount };
  };
  const getInsights = (campaign: any) => {
    if (campaign.insights && campaign.insights.data && campaign.insights.data.length > 0) {
      return campaign.insights.data[0];
    }
    return null;
  };

  const getResults = (insights: any, objective: string) => {
    if (!insights || !insights.actions) return "-";
    let resultValue = 0;
    if (objective === 'OUTCOME_ENGAGEMENT' || objective === 'MESSAGES') {
        const msgAction = insights.actions.find((a: any) => 
            a.action_type === 'onsite_conversion.messaging_conversation_started_7d' || 
            a.action_type === 'messaging_conversation_started_7d'
        );
        resultValue = msgAction ? Number(msgAction.value) : 0;
    } else {
        const defaultAction = insights.actions.find((a: any) => a.action_type === 'link_click');
        resultValue = defaultAction ? Number(defaultAction.value) : 0;
    }
    return resultValue > 0 ? resultValue : "-";
  };

  // 📩 មុខងារផ្ញើរបាយការណ៍សង្ខេបទៅ Telegram (ទាំងចុចផ្ទាល់ និង Auto ១ថ្ងៃម្ដង)
  const sendTelegramDailyReport = async (isAuto = false) => {
    try {
      const clientChatId = typeof window !== 'undefined' ? localStorage.getItem('client_telegram_chat_id') : '';
      const activeBotToken = typeof window !== 'undefined' ? (localStorage.getItem('system_telegram_bot_token') || localStorage.getItem('client_telegram_bot_token')) : '';

      if (!clientChatId) {
        if (!isAuto) showToast("⚠️ សូមភ្ជាប់ Telegram Chat ID នៅក្នុងផ្ទាំង Telegram Bot ជាមុនសិន!", "error");
        return;
      }

      let sourceAds = adsList || [];
      if (selectedDatePreset.toLowerCase() !== 'today') {
        const token = isFbConnected ? 'server' : '';
        const tokenParam = '';
        const pageTokenParam = '';
        const allCampIds = campaignsList.map((c: any) => c.id).filter(Boolean);
        const queryParam = selectedAdAccount
          ? `adAccountId=${selectedAdAccount}`
          : allCampIds.length > 0
            ? `campaignIds=${allCampIds.join(',')}`
            : '';
        if (queryParam) {
          const todayRes = await authFetch(`/api/ads?${queryParam}&datePreset=today${tokenParam}${pageTokenParam}`);
          const todayData = await todayRes.json();
          if (todayData.success && Array.isArray(todayData.ads)) {
            sourceAds = todayData.ads;
          }
        }
      }
      if (sourceAds.length === 0) {
        if (!isAuto) showToast("⚠️ មិនទាន់មានទិន្នន័យ Ads សម្រាប់ផ្ញើរបាយការណ៍ទេ!", "error");
        return;
      }

      let totalSpend = 0;
      let totalResults = 0;
      let totalImpressions = 0;
      let totalReach = 0;
      let activeCount = 0;

      let bestAd: { name: string; cpa: number; results: number; spend: number } | null = null;
      let worstAd: { name: string; spend: number; results: number } | null = null;

      for (const ad of sourceAds) {
        if (ad.effective_status === 'ACTIVE') activeCount++;
        const ins = ad.insights?.data?.[0] || {};
        const spend = parseFloat(ins.spend || '0');
        const imps = parseInt(ins.impressions || '0', 10);
        const reach = parseInt(ins.reach || '0', 10);

        let results = 0;
        if (Array.isArray(ins.actions)) {
          const msgAction = ins.actions.find((a: any) =>
            a.action_type === 'onsite_conversion.messaging_conversation_started_7d' ||
            a.action_type === 'onsite_conversion.total_messaging_connection' ||
            a.action_type === 'lead'
          );
          if (msgAction) results = parseInt(msgAction.value || '0', 10);
        }

        totalSpend += spend;
        totalResults += results;
        totalImpressions += imps;
        totalReach += reach;

        if (results > 0) {
          const cpa = spend / results;
          if (!bestAd || cpa < bestAd.cpa) {
            bestAd = { name: ad.name || ad.id, cpa, results, spend };
          }
        }
        if (spend > 0 && (!worstAd || (results === 0 && spend > worstAd.spend) || (worstAd.results > 0 && results === 0))) {
          worstAd = { name: ad.name || ad.id, spend, results };
        }
      }

      const avgCpa = totalResults > 0 ? totalSpend / totalResults : 0;
      const pageName = selectedPageData?.name || selectedAdAccount || 'Facebook Ads';
      const todayStr = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });

      const res = await authFetch('/api/telegram', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'daily_report',
          chatId: clientChatId,
          payload: {
            pageName,
            dateStr: todayStr,
            totalSpend,
            totalResults,
            avgCpa,
            totalImpressions,
            totalReach,
            activeCount,
            totalAds: sourceAds.length,
            bestAd: bestAd ? { name: bestAd.name, results: bestAd.results, cpa: bestAd.cpa } : null,
            worstAd: worstAd && worstAd.results === 0 ? { name: worstAd.name, spend: worstAd.spend, results: worstAd.results } : null,
          },
        }),
      });
      const data = await res.json();
      if (data.success) {
        if (typeof window !== 'undefined') {
          localStorage.setItem('tg_last_daily_report_date', new Date().toISOString().slice(0, 10));
        }
        if (!isAuto) showToast("✅ បានផ្ញើរបាយការណ៍ទៅ Telegram ជោគជ័យ!", "success");
      } else {
        if (!isAuto) showToast(`❌ ផ្ញើមិនបានសម្រេច: ${data.error || 'Unknown error'}`, "error");
      }
    } catch (err: any) {
      if (!isAuto) showToast(`❌ មានបញ្ហា: ${err.message}`, "error");
    }
  };

  // ⏰ Auto ផ្ញើរបាយការណ៍ទៅ Telegram ១ថ្ងៃម្ដង ពេលបើក Dashboard ហើយទិន្នន័យ Ads ទាញរួច
  useEffect(() => {
    if (typeof window === 'undefined' || !adsList || adsList.length === 0) return;
    const clientChatId = localStorage.getItem('client_telegram_chat_id');
    if (!clientChatId) return;
    const today = new Date().toISOString().slice(0, 10);
    const lastSent = localStorage.getItem('tg_last_daily_report_date');
    if (lastSent !== today) {
      localStorage.setItem('tg_last_daily_report_date', today);
      sendTelegramDailyReport(true);
    }
  }, [adsList]);

  // 📊 មុខងារទាញយករបាយការណ៍ចំណាយ Ad ជា Excel / CSV មួយចុច (Bento Report Exporter)
  const handleExportReport = () => {
    try {
      let currentList: any[] = [];
      let stateSelectedIds: string[] = [];
      let tabLabel = "";

      if (activeManageTab === 'CAMPAIGNS') {
        currentList = campaignsList;
        stateSelectedIds = selectedCampaigns;
        tabLabel = "Campaigns";
      } else if (activeManageTab === 'ADSETS') {
        currentList = adsetsList;
        stateSelectedIds = selectedAdSets;
        tabLabel = "AdSets";
      } else {
        currentList = adsList;
        stateSelectedIds = selectedAds;
        tabLabel = "Ads";
      }

      // ជ្រើសរើសទិន្នន័យ (បើបាន Tick គឺ Export តែប៉ុស្តិ៍ដែល Tick បើអត់ Tick គឺ Export ទាំងអស់)
      const sourceList: any[] = stateSelectedIds.length > 0 
        ? currentList.filter((item: any) => stateSelectedIds.some((id: string) => String(id) === String(item.id)))
        : currentList;

      if (!sourceList || sourceList.length === 0) {
        showToast("⚠️ មិនមានទិន្នន័យសម្រាប់ទាញយករបាយការណ៍ទេ!", "error");
        return;
      }

      // ក្បាលតារាង (Headers) សម្រាប់ Excel/CSV
      const headers = [
        "លេខសម្គាល់ (ID)",
        "ឈ្មោះ (Name)",
        "ប្រភេទ (Type)",
        "ស្ថានភាព (Status)",
        "ថវិកា (Budget)",
        "លទ្ធផល/ឆាត (Results/Messages)",
        "ថ្លៃក្នុង១លទ្ធផល (Cost per Result / CPA)",
        "ការចំណាយសរុប (Amount Spent $)",
        "ចំនួនបង្ហាញ (Impressions)",
        "ចំនួនមនុស្សបានឃើញ (Reach)",
        "កាលបរិច្ឆេទ Export (Export Date)"
      ];

      const exportDate = new Date().toLocaleDateString('km-KH');

      const rows = sourceList.map((item: any) => {
        const ins = getInsights(item);
        const results = getResults(ins, item.objective || '');
        const spend = ins && ins.spend ? Number(ins.spend).toFixed(2) : "0.00";
        const cpa = (results !== "-" && spend && Number(results) > 0)
          ? "$" + (Number(spend) / Number(results)).toFixed(2)
          : "-";
        const impressions = ins && ins.impressions ? ins.impressions : "0";
        const reach = ins && ins.reach ? ins.reach : "0";

        let budgetStr = "-";
        if (item.daily_budget) {
          budgetStr = `$${(Number(item.daily_budget) / 100).toFixed(2)}/day`;
        } else if (item.lifetime_budget) {
          budgetStr = `$${(Number(item.lifetime_budget) / 100).toFixed(2)} (Lifetime)`;
        }

        const status = (item.effective_status || item.status || "UNKNOWN").toUpperCase();
        const cleanName = (item.name || "").replace(/"/g, '""');

        return [
          `"${item.id}"`,
          `"${cleanName}"`,
          `"${tabLabel}"`,
          `"${status}"`,
          `"${budgetStr}"`,
          `"${results}"`,
          `"${cpa}"`,
          `"${spend}"`,
          `"${impressions}"`,
          `"${reach}"`,
          `"${exportDate}"`
        ].join(",");
      });

      // បន្ថែមជួរបូកសរុប (Summary Total Row)
      const totalSpend = sourceList.reduce((acc, item) => {
        const ins = getInsights(item);
        return acc + (ins && ins.spend ? Number(ins.spend) : 0);
      }, 0);

      const totalResults = sourceList.reduce((acc, item) => {
        const ins = getInsights(item);
        const r = getResults(ins, item.objective || '');
        return acc + (r !== "-" ? Number(r) : 0);
      }, 0);

      const avgCpa = totalResults > 0 ? "$" + (totalSpend / totalResults).toFixed(2) : "-";

      const summaryRow = [
        `"សរុប (TOTAL)"`,
        `"ចំនួន ${sourceList.length} ប៉ុស្តិ៍"`,
        `"${tabLabel}"`,
        `"-"`,
        `"-"`,
        `"${totalResults}"`,
        `"${avgCpa}"`,
        `"${totalSpend.toFixed(2)}"`,
        `"-"`,
        `"-"`,
        `"${exportDate}"`
      ].join(",");

      // UTF-8 BOM (\uFEFF) ធានាថាភាសាខ្មែរមិនបែកពុម្ពអក្សរក្នុង Microsoft Excel 100%
      const csvContent = "\uFEFF" + [headers.join(","), ...rows, summaryRow].join("\r\n");

      // បង្កើត Blob និងទាញយក File
      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      const timestamp = new Date().toISOString().slice(0, 10);
      link.setAttribute("href", url);
      link.setAttribute("download", `1ClickBoostAds_Report_${tabLabel}_${timestamp}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      showToast(`📊 បានទាញយករបាយការណ៍ ${tabLabel} (${sourceList.length} ប៉ុស្តិ៍) ជា Excel/CSV ជោគជ័យ!`, "success");
    } catch (err: any) {
      showToast("❌ បរាជ័យក្នុងការទាញយករបាយការណ៍: " + err.message, "error");
    }
  };

  const handleSort = (field: string) => {
    const isAsc = sortField === field && sortDirection === 'desc';
    const direction = isAsc ? 'asc' : 'desc';
    setSortField(field);
    setSortDirection(direction);

    const sorted = [...campaignsList].sort((a, b) => {
      let valA: any = "";
      let valB: any = "";
      if (field === 'name') {
        valA = (a.name || "").toLowerCase();
        valB = (b.name || "").toLowerCase();
        return direction === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
      } else if (field === 'status') {
        valA = a.effective_status || a.status || "";
        valB = b.effective_status || b.status || "";
        return direction === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
      } else if (field === 'results') {
        valA = Number(getResults(getInsights(a), a.objective)) || 0;
        valB = Number(getResults(getInsights(b), b.objective)) || 0;
      } else if (field === 'spend') {
        valA = Number(getInsights(a)?.spend) || 0;
        valB = Number(getInsights(b)?.spend) || 0;
      } else if (field === 'impressions') {
        valA = Number(getInsights(a)?.impressions) || 0;
        valB = Number(getInsights(b)?.impressions) || 0;
      } else if (field === 'reach') {
        valA = Number(getInsights(a)?.reach) || 0;
        valB = Number(getInsights(b)?.reach) || 0;
      } else if (field === 'budget') {
        valA = Number(a.daily_budget || a.lifetime_budget) || 0;
        valB = Number(b.daily_budget || b.lifetime_budget) || 0;
      }
      return direction === 'asc' ? valA - valB : valB - valA;
    });
    setCampaignsList(sorted);
  };

  const fetchCampaigns = async (customPreset?: string) => {
    // ១. ទាញយក Token, Ad Account ID និង ថ្ងៃខែ (Date Preset) ឱ្យបានច្បាស់លាស់
    const clientToken = isFbConnected ? 'server' : '';
    const adAccountId = selectedAdAccount || localStorage.getItem('selectedAdAccount');
    const rawPreset = customPreset || selectedDatePreset || localStorage.getItem('selectedDatePreset') || 'maximum';
    const apiDatePreset = rawPreset.toLowerCase() === 'lifetime' ? 'maximum' : rawPreset.toLowerCase();

    // ២. ឆែកមើល៖ បើអត់ទាន់មាន Token ឬ Ad Account ID ទើបផ្អាកដំណើរការ
    if (!isFbConnected) {
      console.warn("សូម Connect Facebook ជាមុនសិន!");
      return;
    }

    if (!adAccountId) {
      console.warn("រកមិនឃើញ Ad Account ID ទេ!");
      return;
    }

    setLoadingCampaigns(true);
    try {
      const cleanAccountId = String(adAccountId).replace('act_', '');

      // ៣. ទាញទិន្នន័យ Campaigns តាម Server Proxy (គ្មាន Token លើ Browser)
      const fbRes = await fbGraphFetch(
        `act_${cleanAccountId}/campaigns?fields=id,name,status,effective_status,objective,daily_budget,lifetime_budget,start_time,stop_time,ads{id,name,status,effective_status,issues_info},adsets{id,status,effective_status,daily_budget,lifetime_budget},insights.date_preset(${apiDatePreset}){spend,impressions,reach,actions}&limit=100`
      );
      const fbData = await fbRes.json();

      if (fbData && Array.isArray(fbData.data)) {
        const processedCampaigns = fbData.data.map((camp: any) => ({
          ...camp,
          effective_status: resolveCampaignDeliveryStatus(camp)
        }));
        setCampaignsList(processedCampaigns);

        // ពិនិត្យផ្ទៀងផ្ទាត់ស្ថានភាព Approved/Disapproved សម្រាប់ការជូនដំណឹង Telegram ផងដែរ
        const allInnerAds = fbData.data.flatMap((c: any) => c.ads?.data || []);
        checkAdsReviewNotifications(allInnerAds);
      } else {
        // Fallback ទៅកាន់ API ខាងក្រោយបើចាំបាច់
        const response = await authFetch(`/api/campaigns?adAccountId=${cleanAccountId}&datePreset=${apiDatePreset}`);
        const data = await response.json();
        if (data.success) {
          setCampaignsList(data.campaigns);
          const allInnerAds = (data.campaigns || []).flatMap((c: any) => c.ads?.data || []);
          checkAdsReviewNotifications(allInnerAds);
        } else {
          console.error("API Error message:", data.error);
        }
      }
    } catch (error) {
      console.error("Fetch Campaigns Error:", error);
    } finally {
      setLoadingCampaigns(false);
    }
  };

  // 🌟 មុខងារទាញយកទិន្នន័យទឹកប្រាក់ជំពាក់ (Outstanding Balance) ពី Facebook API តាម Server Proxy
  const fetchBillingInfo = async () => {
    const adAccountId = selectedAdAccount || localStorage.getItem('selectedAdAccount');

    if (!isFbConnected || !adAccountId) return;

    try {
      const cleanAccountId = String(adAccountId).replace('act_', '');
      const res = await fbGraphFetch(`act_${cleanAccountId}?fields=balance,currency`);
      const data = await res.json();

      if (!data.error && data.balance !== undefined) {
        // បើ data.balance ផ្ញើមកជាសេន (ឧ. 40298  = $402.98) ពេលចែកនឹង 100 វានឹងត្រូវ
        // ប៉ុន្តែបើគណនីខ្លះវាផ្ញើជាដុល្លារស្រាប់ ហើយយើងទៅចែកនឹង 100 ទៀត វានឹងខុសប្រាកដណាស់!
        
        let calculatedBalance = data.balance / 100;
        
        // ពិនិត្យមើល Currency របស់ Ad Account ផងដែរ
        console.log("Account Currency:", data.currency);

        setBillingInfo(prev => ({
          ...prev,
          balance: calculatedBalance 
        }));
      }
    } catch (error) {
      console.error("Fetch Billing Error:", error);
    }
  };

  // 🌟 មុខងារសម្រាប់ចុច Refresh ទិន្នន័យដោយដៃ (Manual Refresh)
  const [isRefreshing, setIsRefreshing] = useState(false);

  const handleManualRefresh = async () => {
    setIsRefreshing(true);
    try {
      if (activeManageTab === 'CAMPAIGNS' || typeof fetchCampaigns === 'function') {
        await fetchCampaigns();
      }
      if (activeManageTab === 'ADSETS' && typeof fetchAdsets === 'function') {
        await fetchAdsets();
      }
      if (activeManageTab === 'ADS' && typeof fetchAds === 'function') {
        await fetchAds();
      }
      showToast("🔄 បានទាញយកទិន្នន័យថ្មីពី Facebook ដោយជោគជ័យ!", "success");
    } catch (err) {
      showToast("❌ បរាជ័យក្នុងការ Refresh ទិន្នន័យ!", "error");
    } finally {
      setIsRefreshing(false);
    }
  };

  // ⚡ មុខងារ Sync Data ភ្លាមៗ (ទាញយក Post ថ្មីៗ និង Update ទិន្នន័យពី Facebook ក្នុង ១ វិនាទី)
  const [isSyncingData, setIsSyncingData] = useState(false);

  const handleQuickSyncAllData = async () => {
    if (isSyncingData) return;
    setIsSyncingData(true);
    showToast("⚡ កំពុងទាញយក Post ថ្មីៗ និង Sync Data ពី Facebook...", "info");

    try {
      const token = isFbConnected ? 'server' : '';
      const currentPageId = selectedPage || localStorage.getItem('selectedPage');
      const pageInfo = pages.find(p => p.id === currentPageId);

      const tasks: Promise<any>[] = [];

      // ១. ទាញយក Post ថ្មីៗបង្អស់ពី Facebook Page ភ្លាមៗ (Force Fetch គ្មាន Cache)
      if (pageInfo && pageInfo.id) {
        tasks.push(
          authFetch('/api/posts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 
              pageId: pageInfo.id
            })
          })
          .then(res => res.json())
          .then(data => {
            if (data.success && data.posts && data.posts.length > 0) {
              setPosts(data.posts);
              setPostsNextCursor(data.nextCursor || null);
              localStorage.setItem(`cached_posts_${pageInfo.id}`, JSON.stringify(data.posts));
              const savedPost = localStorage.getItem("selectedPost");
              if (savedPost && data.posts.find((p: any) => p.id === savedPost)) {
                setSelectedPost(savedPost);
              } else {
                setSelectedPost(data.posts[0].id);
                localStorage.setItem("selectedPost", data.posts[0].id);
              }
            }
          })
          .catch(e => console.error("Sync posts error:", e))
        );
      }

      // ២. ទាញយក Ad Accounts ថ្មីៗ
      tasks.push(fetchAdAccounts().catch(() => {}));

      // ៣. ទាញយក Campaigns, Ad Sets, Ads ថ្មីៗ
      tasks.push(fetchCampaigns().catch(() => {}));
      if (typeof fetchAdsets === 'function') tasks.push(fetchAdsets().catch(() => {}));
      if (typeof fetchAds === 'function') tasks.push(fetchAds().catch(() => {}));

      await Promise.allSettled(tasks);
      showToast("⚡ បានទាញយក Post ថ្មីៗ និងធ្វើសមកាលកម្មទិន្នន័យជោគជ័យក្នុង ១ វិនាទី!", "success");
    } catch (err: any) {
      showToast("❌ បរាជ័យក្នុងការ Sync: " + err.message, "error");
    } finally {
      setIsSyncingData(false);
    }
  };

  // 🌟 Logic សម្រាប់ AI Generator (គាំទ្រ Khmer E-Commerce Quick Templates មួយចុច)
  const generateAiCopy = async (customPrompt?: string) => {
    const promptToSend = (typeof customPrompt === 'string' && customPrompt.trim()) ? customPrompt : aiInput;
    if (!promptToSend.trim() && !aiMedia) return alert("⚠️ សូមវាយអត្ថបទ ឬជ្រើសរើស Template ខាងលើជាមុនសិន!");
    if (customPrompt && typeof customPrompt === 'string') {
      setAiInput(customPrompt);
    }
    setAiLoading(true);

    try {
      const formData = new FormData();
      formData.append("prompt", promptToSend || "ជួយសរសេរអត្ថបទលក់ផលិតផលក្នុងរូបភាពនេះឱ្យបានទាក់ទាញបំផុត");
      if (aiMedia) {
        formData.append("file", aiMedia);
      }

      const res = await authFetch('/api/ai-copywriter', {
        method: 'POST',
        body: formData
      });
      const data = await res.json();

      if (data.success) {
        setAiResults(data.results || [data.text]);
      } else {
        alert("❌ AI Error: " + data.error);
      }
    } catch (err) {
      console.error(err);
      alert("❌ មានបញ្ហាតភ្ជាប់ទៅកាន់ AI Server!");
    }
    setAiLoading(false);
  };

  // ជំនួយក្នុងការរក្សាទុក AI Prompt និង Media
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiMedia, setAiMedia] = useState<File | null>(null);
  const [aiMediaPreview, setAiMediaPreview] = useState<string>("");

  const handleAiMediaChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setAiMedia(file);
      setAiMediaPreview(URL.createObjectURL(file));
    }
  };

  const removeAiMedia = () => {
    setAiMedia(null);
    setAiMediaPreview("");
  };

  const resetAiChat = () => {
    setAiResults([]);
    setAiInput("");
    setAiMedia(null);
    setAiMediaPreview("");
  };

  // 🌟 មុខងារ Submit Enter Post ID ថ្មី (ទាញយកទិន្នន័យមកបង្ហាញ Preview ភ្លាមៗ)
  const handleEnterPostIdSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setManualPostError("");

    const postId = manualPostId.trim();
    if (!postId) {
      setManualPostError(
        lang === "kh"
          ? "សូមបញ្ចូល Post ID ជាមុនសិន។ (Please enter a Post ID.)"
          : "Please enter a Post ID. (សូមបញ្ចូល Post ID ជាមុនសិន។)"
      );
      return;
    }

    if (!postId.includes("_") && !selectedPage) {
      setManualPostError(
        lang === "kh"
          ? "សូមជ្រើសរើស Facebook Page ជាមុនសិន ឬបញ្ចូលទម្រង់ PageID_PostID។"
          : "Please select a Facebook Page first, or enter PageID_PostID."
      );
      return;
    }

    if (!isFbConnected) {
      setManualPostError(
        lang === "kh"
          ? "សូមភ្ជាប់ Facebook ជាមុនសិន! (Please connect Facebook.)"
          : "Facebook not connected. Please connect Facebook."
      );
      return;
    }

    setIsFetchingManualPost(true);
    try {
      // Facebook Graph API ភាគច្រើនទាមទារទម្រង់ PageID_PostID សម្រាប់ការអាន
      const validFetchId = postId.includes("_") ? postId : `${selectedPage}_${postId}`;

      // ហៅទាញយកទិន្នន័យ Post តាម Server Proxy (ប្រើ Page Token លើ Server)
      const res = await fbGraphFetch(
        `${encodeURIComponent(validFetchId)}?fields=id,message,created_time,full_picture,status_type,attachments,reactions.limit(0).summary(true),comments.limit(0).summary(true),shares`,
        {},
        { pageTokenFor: selectedPage || undefined }
      );
      const data = await res.json();

      if (data.error) {
        setManualPostError(
          lang === "kh"
            ? `មិនអាចទាញយក Post នេះបានទេ៖ ${data.error.message} (សូមប្រាកដថា Post ID នេះពិតជារបស់ Page នេះមែន)`
            : `Unable to fetch this post: ${data.error.message} (Please verify this Post ID belongs to the selected Page.)`
        );
        return;
      }

      // រៀបចំចម្រាញ់ទិន្នន័យ Like, Comment, Share ឱ្យត្រូវក្បួន
      const newPostData = {
        ...data,
        likesCount: data.reactions?.summary?.total_count ?? data.likes?.summary?.total_count ?? 0,
        commentsCount: data.comments?.summary?.total_count ?? 0,
        sharesCount: data.shares?.count ?? 0
      };

      // 🌟 ញាត់ Post ដែលទើបទាញយកបាន ចូលទៅក្នុងតារាង Posts ដើម្បីឱ្យលោត Preview ភ្លាមៗ
      setPosts(prevPosts => {
        const filtered = prevPosts.filter(p => p.id !== data.id && p.id !== postId); // ដកចេញបើមានជាន់គ្នា
        return [newPostData, ...filtered];
      });

      saveParam("selectedPost", data.id, setSelectedPost);
      setIsEnterPostIdModalOpen(false);
      setManualPostId("");
      setManualPostError("");
    } catch (error) {
      console.error("Fetch Post Error:", error);
      setManualPostError(
        lang === "kh"
          ? "មានបញ្ហាតភ្ជាប់ទៅកាន់ Facebook Graph API! សូមព្យាយាមម្តងទៀត។"
          : "Network error connecting to Facebook Graph API. Please try again."
      );
    } finally {
      setIsFetchingManualPost(false);
    }
  };

  // 🌟 States សម្រាប់គ្រប់គ្រងការបង់ប្រាក់ និងមើល Slip
  const [isSlipModalOpen, setIsSlipModalOpen] = useState(false);
  const [selectedClientSlip, setSelectedClientSlip] = useState<any>(null);
  const [isSlipModalFullScreen, setIsSlipModalFullScreen] = useState(false);
  const [fullscreenSlipUrl, setFullscreenSlipUrl] = useState<string | null>(null);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false); // សម្រាប់អតិថិជនបង់ប្រាក់

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (fullscreenSlipUrl) {
          setFullscreenSlipUrl(null);
        } else if (isSlipModalOpen) {
          setIsSlipModalOpen(false);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [fullscreenSlipUrl, isSlipModalOpen]);

  // 🌟 States សម្រាប់ Clients និង Pending Slips Count
  const [clients, setClients] = useState<any[]>([]);
  const [loadingClients, setLoadingClients] = useState(false);
  const [showSubModal, setShowSubModal] = useState(false);

  const clientRowRefs = useRef<{ [key: string]: HTMLTableRowElement | null }>({});
  const [highlightedClientId, setHighlightedClientId] = useState<string | null>(null);
  // 🌟 Filter & Search States សម្រាប់ Subscriptions
  const [clientSearchQuery, setClientSearchQuery] = useState("");
  const [clientStatusFilter, setClientStatusFilter] = useState<'all' | 'active' | 'expiring' | 'expired' | 'pending_slip'>('all');

  // 🌟 State និង Cache សម្រាប់ Facebook Profile Picture / Page Logo របស់អតិថិជន
  const [clientFbLogos, setClientFbLogos] = useState<{ [key: string]: string }>({});

  // 🌟 មុខងារទាញយក ឬស្វែងរករូបភាព Logo / Profile Picture ពី Facebook សម្រាប់អតិថិជន
  const attemptedFbLogoIdsRef = useRef<Set<string>>(new Set());
  const getClientFbPicture = (item: any): string | null => {
    if (!item) return null;
    if (clientFbLogos[item.id]) return clientFbLogos[item.id];
    if (item.page_id && clientFbLogos[item.page_id]) return clientFbLogos[item.page_id];
    if (item.fb_picture || item.picture_url || item.profile_pic) {
      return item.fb_picture || item.picture_url || item.profile_pic;
    }

    const targetPageId = item.page_id ? String(item.page_id).trim() : null;
    const targetName = (item.page_name || item.linked_fb_page || '').trim().toLowerCase();

    if (pages && pages.length > 0) {
      const matched = pages.find((p: any) => {
        if (!p) return false;
        const pId = p.id ? String(p.id).trim() : '';
        const pName = (p.name || '').trim().toLowerCase();
        if (targetPageId && pId && pId === targetPageId) return true;
        if (targetName && pName && (pName === targetName || targetName.includes(pName) || pName.includes(targetName))) return true;
        return false;
      });

      if (matched) {
        const picUrl = matched.picture?.data?.url || matched.picture?.url || (typeof matched.picture === 'string' ? matched.picture : null);
        if (picUrl) return picUrl;
      }
    }

    if (item.page_id) {
      return `https://graph.facebook.com/${item.page_id}/picture?type=normal`;
    }
    if (item.facebook_user_id) {
      return `https://graph.facebook.com/${item.facebook_user_id}/picture?type=normal`;
    }

    return null;
  };

  // 🌟 Auto-resolve Facebook Page Logos សម្រាប់អតិថិជនទាំងអស់ដែលបានភ្ជាប់ FB
  useEffect(() => {
    if (!clients || clients.length === 0) return;

    let cachedLogos: { [key: string]: string } = {};
    try {
      const stored = localStorage.getItem('fb_client_logos_cache');
      if (stored) cachedLogos = JSON.parse(stored);
    } catch {}

    const newLogos = { ...cachedLogos };
    let hasChanges = false;

    clients.forEach((client) => {
      if (!client || newLogos[client.id]) return;

      const targetPageId = client.page_id ? String(client.page_id).trim() : null;
      const targetName = (client.page_name || client.linked_fb_page || '').trim().toLowerCase();

      if (pages && pages.length > 0) {
        const matched = pages.find((p: any) => {
          if (!p) return false;
          const pId = p.id ? String(p.id).trim() : '';
          const pName = (p.name || '').trim().toLowerCase();
          if (targetPageId && pId && pId === targetPageId) return true;
          if (targetName && pName && (pName === targetName || targetName.includes(pName) || pName.includes(targetName))) return true;
          return false;
        });

        if (matched) {
          const pic = matched.picture?.data?.url || matched.picture?.url || (typeof matched.picture === 'string' ? matched.picture : null);
          if (pic) {
            newLogos[client.id] = pic;
            hasChanges = true;
            return;
          }
        }
      }

      if (client.page_id) {
        newLogos[client.id] = `https://graph.facebook.com/${client.page_id}/picture?type=normal`;
        hasChanges = true;
      } else if (client.facebook_user_id) {
        newLogos[client.id] = `https://graph.facebook.com/${client.facebook_user_id}/picture?type=normal`;
        hasChanges = true;
      }
    });

    if (hasChanges || Object.keys(clientFbLogos).length === 0) {
      setClientFbLogos(newLogos);
      try {
        localStorage.setItem('fb_client_logos_cache', JSON.stringify(newLogos));
      } catch {}
    }

    if (isFbConnected) {
      clients.forEach(async (client) => {
        const pageId = client.page_id ? String(client.page_id) : '';
        if (
          pageId &&
          !attemptedFbLogoIdsRef.current.has(pageId) &&
          (!newLogos[client.id] || newLogos[client.id].includes('graph.facebook.com'))
        ) {
          attemptedFbLogoIdsRef.current.add(pageId);
          try {
            const res = await fbGraphFetch(`${encodeURIComponent(pageId)}?fields=picture{url}`);
            if (!res.ok) return;
            const data = await res.json();
            if (data?.picture?.data?.url) {
              setClientFbLogos(prev => {
                const updated = { ...prev, [client.id]: data.picture.data.url };
                try { localStorage.setItem('fb_client_logos_cache', JSON.stringify(updated)); } catch {}
                return updated;
              });
            }
          } catch {}
        }
      });
    }
  }, [clients, pages]);

  const [quickExtendTarget, setQuickExtendTarget] = useState<{ item: any; additionalDays: number } | null>(null);
  const [quickExtendPassword, setQuickExtendPassword] = useState('');
  const [quickExtendError, setQuickExtendError] = useState('');
  const [quickExtendSubmitting, setQuickExtendSubmitting] = useState(false);

  const handleQuickExtendClient = (item: any, additionalDays: number = 30) => {
    setQuickExtendTarget({ item, additionalDays });
    setQuickExtendPassword('');
    setQuickExtendError('');
    setQuickExtendSubmitting(false);
  };

  // 🔐 Admin Reset Devices (1 PC + 1 Phone)
  const handleResetClientDevices = async (item: any) => {
    if (!confirm(`តើបងពិតជាចង់ Reset ឧបករណ៍ (PC & Phone) របស់ ${item.email} មែនទេ?`)) return;
    let adminPassword: string | undefined = undefined;
    if (String(item.email || '').trim().toLowerCase() === String(ADMIN_EMAIL).trim().toLowerCase()) {
      const entered = window.prompt('🔐 សូមបញ្ចូលលេខសម្ងាត់ Admin ដើម្បីបញ្ជាក់ការ Reset ឧបករណ៍គណនី Admin:');
      if (!entered) return;
      adminPassword = entered;
    }
    try {
      const res = await authFetch('/api/admin/clients', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: item.id,
          action: 'reset_devices',
          ...(adminPassword ? { adminPassword } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        showToast('❌ ' + (json.error || 'Reset ឧបករណ៍បរាជ័យ!'), 'error');
        return;
      }
      showToast('🔓 ' + (json.message || 'បាន Reset ឧបករណ៍រួចរាល់!'), 'success');
      fetchClients();
    } catch (err: any) {
      showToast('❌ ' + (err?.message || 'Error'), 'error');
    }
  };

  const handleConfirmQuickExtend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!quickExtendTarget) return;
    const { item, additionalDays } = quickExtendTarget;
    if (!quickExtendPassword.trim()) {
      setQuickExtendError('សូមបញ្ចូលលេខសម្ងាត់ Admin!');
      return;
    }

    setQuickExtendSubmitting(true);
    setQuickExtendError('');
    try {
      const res = await authFetch('/api/admin/clients', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: item.id,
          action: 'extend_client',
          additionalDays,
          adminPassword: quickExtendPassword
        })
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setQuickExtendError(json.error || 'បរាជ័យក្នុងការផ្ទៀងផ្ទាត់');
        setQuickExtendSubmitting(false);
        return;
      }

      setQuickExtendTarget(null);
      setQuickExtendPassword('');
      setQuickExtendError('');
      showToast(`✅ បានបន្តសុពលភាព +${additionalDays} ថ្ងៃជូន ${item.client_name}!`, "success");
      fetchClients(false);
    } catch (err: any) {
      setQuickExtendError(err.message || 'បរាជ័យ');
    } finally {
      setQuickExtendSubmitting(false);
    }
  };


  const fetchClients = async (isInitialLoad = true) => {
    // 🔒 ផ្ទៀងផ្ទាត់ថា Admin ពិតប្រាកដប៉ុណ្ណោះទើបអាចទាញយកបញ្ជីអតិថិជនទាំងអស់បាន
    if (!isAdmin) return;
    if (isInitialLoad) setLoadingClients(true);
    try {
      const res = await authFetch('/api/admin/clients');
      const json = await res.json();
      if (res.ok && json.success && Array.isArray(json.clients)) {
        setClients(json.clients);
      }
    } catch (err) {
      console.warn('Error fetching clients:', err);
    }
    if (isInitialLoad) setLoadingClients(false);
  };

  // 🌟 មុខងារ Auto-Fetch៖ ឆែកមើលអតិថិជនថ្មីរៀងរាល់ ៣០ វិនាទី (ផ្អាកពេល tab លាក់) តែសម្រាប់ Admin ប៉ុណ្ណោះ
  useEffect(() => {
    if (!isAdmin) return;
    fetchClients(true);
    
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      fetchClients(false);
    }, 30000);

    return () => clearInterval(interval);
  }, [isAdmin]);

  // 🌟 Auto-Sync ឈ្មោះផេក និង Token ពី Browser ចូលទៅក្នុង Supabase តាម API សុវត្ថិភាព (១ ទល់ ១)
  useEffect(() => {
    const syncCurrentClientFbToSupabase = async () => {
      const pageId = selectedPage || localStorage.getItem('selectedPage');
      const pageName = fbPageName || localStorage.getItem('fbPageName');
      const adAccId = selectedAdAccount || localStorage.getItem('selectedAdAccount');

      if (isFbConnected && (pageName || pageId)) {
        const { data: { user } } = await supabase.auth.getUser();
        if (user?.email) {
          await authFetch('/api/client/me', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              page_id: pageId || null,
              page_name: pageName || null,
              linked_fb_page: pageName || pageId || null,
              ad_account_id: adAccId ? `act_${String(adAccId).replace('act_', '')}` : null
            })
          });
        }
      }
      if (isAdmin) fetchClients();
    };

    syncCurrentClientFbToSupabase();
  }, [isFbConnected, fbPageName, selectedPage, selectedAdAccount, isAdmin]);

  // 🎯 Smart Ad Rules: Auto-Guard Background Runner (ដំណើរការតាមដានដាច់ដោយឡែកតាម Ad Account នីមួយៗ មិនឆ្លងទៅ Account ផ្សេង)
  useEffect(() => {
    const cleanAdAccountId = (selectedAdAccount || '').replace(/^act_/, '').trim();
    if (!isFbConnected || !cleanAdAccountId) return;

    let cancelled = false;
    const configKey = `smart_ad_rules_config_${cleanAdAccountId}`;
    const logsKey = `smart_ad_rules_logs_${cleanAdAccountId}`;

    const checkSmartRulesAuto = async () => {
      try {
        const savedConfig = localStorage.getItem(configKey);
        if (!savedConfig) return;
        const config = JSON.parse(savedConfig);
        if (!config || !config.enabled) return;

        const token = isFbConnected ? 'server' : '';
        if (!token) return;

        const chatId = localStorage.getItem('client_telegram_chat_id') || undefined;

        const res = await authFetch('/api/smart-rules', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            access_token: token,
            ad_account_id: cleanAdAccountId,
            config: {
              ...config,
              chatId
            }
          })
        });

        if (cancelled) return;

        const data = await res.json();
        if (!cancelled && data.success && data.triggeredCount > 0) {
          const existingLogs = JSON.parse(localStorage.getItem(logsKey) || '[]');
          const updatedLogs = [...data.actions, ...existingLogs].slice(0, 25);
          localStorage.setItem(logsKey, JSON.stringify(updatedLogs));

          showToast(`🎯 Smart Rules (act_${cleanAdAccountId}): បានផ្អាក ${data.triggeredCount} Ad(s) ដែលស៊ីលុយអត់សារ ឬ CPA ឡើងខ្ពស់!`, "info");
          if (typeof fetchAds === 'function') fetchAds();
          if (typeof fetchCampaigns === 'function') fetchCampaigns();
        }
      } catch (err) {
        console.error("Smart rules background runner error:", err);
      }
    };

    // ដំណើរការត្រួតពិនិត្យលើកទី ១ ក្រោយពេល Login ចូលបាន ១០ វិនាទី
    const initialTimer = setTimeout(checkSmartRulesAuto, 10000);

    // បន្ទាប់មកដំណើរការរៀងរាល់ ១៥ នាទី
    const intervalTimer = setInterval(checkSmartRulesAuto, 15 * 60 * 1000);

    return () => {
      cancelled = true;
      clearTimeout(initialTimer);
      clearInterval(intervalTimer);
    };
  }, [isFbConnected, selectedAdAccount]);

  const pendingSlipsCount = clients.filter(c => c.slip_status === 'pending').length;
  // 🌟 States បន្ថែមសម្រាប់កែប្រែ (Edit Client)
  const [isEditClientModalOpen, setIsEditClientModalOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<any>(null);
  const [editClientName, setEditClientName] = useState('');
  const [editClientEmail, setEditClientEmail] = useState('');
  const [editClientPassword, setEditClientPassword] = useState('');
  const [editClientPhone, setEditClientPhone] = useState('');
  const [editLinkedFbPage, setEditLinkedFbPage] = useState('');
  const [editPackageName, setEditPackageName] = useState('');
  const [editAmountPaid, setEditAmountPaid] = useState('');
  
  // States ថ្មីសម្រាប់ Profile និង Account អតិថិជន (មាន Password)
  const [clientName, setClientName] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [clientPassword, setClientPassword] = useState(''); // 👈 ថែម Password
  const [clientPhone, setClientPhone] = useState('');
  const [linkedFbPage, setLinkedFbPage] = useState('');
  const [packageName, setPackageName] = useState('១ ខែ (Standard)');
  const [durationDays, setDurationDays] = useState(30);
  const [amountPaid, setAmountPaid] = useState('');

  useEffect(() => {
    if (activeTab === 'SUBSCRIPTIONS') {
      fetchClients();
    }
  }, [activeTab]);


  // 🟢 មុខងារបើក Pop-up កែប្រែ និងទាញទិន្នន័យចាស់មកបំពេញស្រាប់
  
  const handleOpenEditClient = (client: any) => {
    setEditingClient(client);
    setEditClientName(client.client_name || '');
    setEditClientEmail(client.email || '');
    setEditClientPassword('');
    setEditClientPhone(client.phone || '');
    setEditLinkedFbPage(client.linked_fb_page || '');
    setEditPackageName(client.package_name || '');
    setEditAmountPaid(client.amount || '');
    
    // 🌟 បន្ថែមទាញយកថ្ងៃខែចាប់ផ្តើម និងផុតកំណត់ចាស់មកជាមួយ
    setEditStartDate(client.start_date ? client.start_date.split('T')[0] : '');
    setEditExpiryDate(client.expiry_date ? client.expiry_date.split('T')[0] : '');
    
    setIsEditClientModalOpen(true);
  };
  // 🟢 មុខងារបញ្ជូនទិន្នន័យដែលបានកែប្រែទៅកាន់ Admin API សុវត្ថិភាព
  const handleUpdateClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingClient) return;

    try {
      const updatePayload: any = {
        id: editingClient.id,
        action: 'update_client',
        client_name: editClientName,
        email: editClientEmail,
        phone: editClientPhone,
        linked_fb_page: editLinkedFbPage,
        package_name: editPackageName,
        amount: editAmountPaid ? Number(editAmountPaid) : 0,
        start_date: editStartDate ? new Date(editStartDate).toISOString() : editingClient.start_date,
        expiry_date: editExpiryDate ? new Date(editExpiryDate).toISOString() : editingClient.expiry_date,
        slip_status: 'approved', 
        status: 'active'
      };

      const res = await authFetch('/api/admin/clients', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updatePayload)
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Update failed');

      setClients(prev => prev.map(c => c.id === editingClient.id ? { ...c, ...updatePayload } : c));

      showToast("✅ បានកែប្រែព័ត៌មានអតិថិជនដោយជោគជ័យ!", "success");
      setIsEditClientModalOpen(false);
      fetchClients(); 
      
    } catch (err: any) {
      alert("❌ បរាជ័យក្នុងការកែប្រែ: " + err.message);
    }
  };

  // 🟢 មុខងារបន្តអាយុកាលសេវាស្វ័យប្រវត្តិ (+៣០ ថ្ងៃ)
  const handleRenewSubscription = async (client: any) => {
    if (!confirm(`តើបងពិតជាចង់បន្តសេវាកម្មជូនអតិថិជន "${client.client_name}" ចំនួន ៣០ថ្ងៃ បន្ថែមទៀតមែនទេ?`)) return;

    try {
      const res = await authFetch('/api/admin/clients', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: client.id, action: 'renew_30d' })
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Renew failed');

      showToast(`✅ បានបន្តសេវាជូន ${client.client_name} រយៈពេល ៣០ថ្ងៃដោយជោគជ័យ!`, "success");
      fetchClients(); 
    } catch (err: any) {
      alert("❌ បរាជ័យក្នុងការបន្តសេវា: " + err.message);
    }
  };

 // 🟢 មុខងារអនុម័ត Slip ទឹកប្រាក់ (Approve Slip) និងបំបាត់ Alert
  const handleApproveSlip = async (client: any) => {
    if (!confirm(`តើអ្នកពិតជាចង់អនុម័ត (Approve) គណនី ${client.client_name} នេះមែនទេ?`)) return;

    try {
      const res = await authFetch('/api/admin/clients', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: client.id, action: 'approve_slip' })
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Approve failed');

      showToast(`✅ បានអនុម័តគណនី ${client.client_name} រួចរាល់!`, "success");
      fetchClients(); 
    } catch (err: any) {
      alert("❌ បរាជ័យ: " + err.message);
    }
  };

  // 🟢 មុខងារបើកផ្ទាំងមើល Slip របស់អតិថិជន
  const handleOpenSlipModal = (client: any) => {
    setSelectedClientSlip(client);
    setIsSlipModalOpen(true);
  };

  // 📊 ទាញយកទិន្នន័យអតិថិជនជា Excel / CSV (Export CRM Data)
  const handleExportClientsToCSV = () => {
    if (!clients || clients.length === 0) {
      showToast("⚠️ មិនមានទិន្នន័យអតិថិជនដើម្បី Export ទេ!", "error");
      return;
    }
    const headers = ["ឈ្មោះអតិថិជន", "អ៊ីមែល", "លេខទូរស័ព្ទ", "កញ្ចប់សេវា", "តម្លៃ ($)", "កាលបរិច្ឆេទចាប់ផ្តើម", "កាលបរិច្ឆេទផុតកំណត់", "ស្ថានភាពសេវា", "ស្ថានភាព Slip", "Facebook Page"];
    const rows = clients.map(c => [
      `"${(c.client_name || '').replace(/"/g, '""')}"`,
      `"${(c.email || '').replace(/"/g, '""')}"`,
      `"${(c.phone || '').replace(/"/g, '""')}"`,
      `"${(c.package_name || '').replace(/"/g, '""')}"`,
      `"${Number(c.amount || 0).toFixed(2)}"`,
      `"${c.start_date ? new Date(c.start_date).toLocaleDateString('en-CA') : ''}"`,
      `"${c.expiry_date ? new Date(c.expiry_date).toLocaleDateString('en-CA') : ''}"`,
      `"${new Date(c.expiry_date) < new Date() ? 'ផុតកំណត់ (Expired)' : 'សកម្ម (Active)'}"`,
      `"${c.slip_status || 'none'}"`,
      `"${(c.linked_fb_page || c.page_name || '').replace(/"/g, '""')}"`
    ]);
    const csvContent = "\uFEFF" + [headers.join(","), ...rows.map(r => r.join(","))].join("\r\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Clients_CRM_Report_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast("📊 បានទាញយកទិន្នន័យអតិថិជនជា Excel/CSV ជោគជ័យ!", "success");
  };

  // 📋 ចម្លងព័ត៌មានអតិថិជន (Copy Email / Phone)
  const handleCopyClientText = (text: string, label: string) => {
    if (!text || text === '-' || text === 'គ្មានលេខទូរស័ព្ទ') return;
    navigator.clipboard.writeText(text);
    showToast(`📋 បានចម្លង ${label}: ${text}`, "success");
  };

  // 🌟 កូដថ្មីដែលបញ្ជូនទិន្នន័យទៅឱ្យ API ធ្វើការងារទាំង ២ ខាងលើ
  const handleAddClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientName || !clientEmail || !clientPassword) {
      return alert('សូមបញ្ចូលឈ្មោះ អ៊ីមែល និងលេខសម្ងាត់អតិថិជនឱ្យបានគ្រប់គ្រាន់!');
    }

    try {
      // ហៅ API ដែលយើងទើបបង្កើត
      const res = await authFetch('/api/create-client', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientName,
          email: clientEmail,
          password: clientPassword,
          phone: clientPhone,
          linkedFbPage,
          packageName,
          durationDays,
          amountPaid
        })
      });

      const data = await res.json();

      if (data.success) {
        alert('✅ បង្កើតគណនីជោគជ័យ! អតិថិជនអាចយក Email និង Password នេះទៅ Login បានឥឡូវនេះ។');
        // សម្អាតប្រអប់ទិន្នន័យវិញ
        setClientName(''); setClientEmail(''); setClientPassword(''); setClientPhone(''); 
        setLinkedFbPage(''); setAmountPaid(''); setShowSubModal(false);
        fetchClients(); 
      } else {
        alert('❌ បរាជ័យក្នុងការបង្កើតគណនី: ' + data.error);
      }
    } catch (err) {
      alert('❌ មានបញ្ហាតភ្ជាប់ទៅកាន់ Server API!');
    }
  };

  const handleDeleteClient = async (id: string) => {
    if (!confirm('តើបងពិតជាចង់លុបទិន្នន័យអតិថិជននេះមែនទេ?')) return;
    const res = await authFetch(`/api/admin/clients?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (res.ok) fetchClients();
  };

  const toggleAccordion = (section: string) => {
    setExpandedPlacements(prev => ({ ...prev, [section]: !(prev as any)[section] }));
  };

  const handlePlatformChange = (platform: string) => {
    const newPlatforms = { ...platforms, [platform]: !(platforms as any)[platform] };
    setPlatforms(newPlatforms);
    localStorage.setItem("platforms", JSON.stringify(newPlatforms));
  };

  const handleDetailedPlacementChange = (key: string) => {
    const newDetailed = { ...detailedPlacements, [key]: !(detailedPlacements as any)[key] };
    setDetailedPlacements(newDetailed);
    localStorage.setItem("detailedPlacements", JSON.stringify(newDetailed));
  };

  const saveParam = (key: string, value: string, setter: any) => {
    setter(value);
    localStorage.setItem(key, value);
  };

  useEffect(() => {
    if (localStorage.getItem("campaignName")) setCampaignName(localStorage.getItem("campaignName")!);
    if (localStorage.getItem("adsetName")) setAdsetName(localStorage.getItem("adsetName")!);
    if (localStorage.getItem("adName")) setAdName(localStorage.getItem("adName")!);
    if (localStorage.getItem("obj")) setObjective(localStorage.getItem("obj")!);
    if (localStorage.getItem("conversionLoc")) setConversionLocation(localStorage.getItem("conversionLoc")!);
    if (localStorage.getItem("performanceGoal")) setPerformanceGoal(localStorage.getItem("performanceGoal")!);
    if (localStorage.getItem("ageMin")) setAgeMin(localStorage.getItem("ageMin")!);
    if (localStorage.getItem("ageMax")) setAgeMax(localStorage.getItem("ageMax")!);
    if (localStorage.getItem("gender")) setGender(localStorage.getItem("gender")!);
    if (localStorage.getItem("location")) setLocation(localStorage.getItem("location")!);
    if (localStorage.getItem("targeting")) setTargeting(localStorage.getItem("targeting")!);
    if (localStorage.getItem("placementType")) setPlacementType(localStorage.getItem("placementType")!);
    if (localStorage.getItem("deviceType")) setDeviceType(localStorage.getItem("deviceType")!);
    if (localStorage.getItem("osType")) setOsType(localStorage.getItem("osType")!);
    if (localStorage.getItem("wifiOnly")) setWifiOnly(localStorage.getItem("wifiOnly") === "true");
    if (localStorage.getItem("budgetType")) setBudgetType(localStorage.getItem("budgetType")!);
    if (localStorage.getItem("budget")) setBudget(localStorage.getItem("budget")!);
    if (localStorage.getItem("duration")) setDuration(localStorage.getItem("duration")!);
    if (localStorage.getItem("scheduleEnabled")) setScheduleEnabled(localStorage.getItem("scheduleEnabled") === "true");
    if (localStorage.getItem("scheduleStartHour")) setScheduleStartHour(Number(localStorage.getItem("scheduleStartHour")));
    if (localStorage.getItem("scheduleEndHour")) setScheduleEndHour(Number(localStorage.getItem("scheduleEndHour")));
    const savedScheduleDays = localStorage.getItem("scheduleDays");
    if (savedScheduleDays) {
      try {
        const parsedDays = JSON.parse(savedScheduleDays);
        if (Array.isArray(parsedDays)) setScheduleDays(parsedDays);
      } catch(e) {}
    }
    const savedScheduleGrid = localStorage.getItem("scheduleGrid");
    if (savedScheduleGrid) {
      try {
        const parsedGrid = JSON.parse(savedScheduleGrid);
        if (Array.isArray(parsedGrid) && parsedGrid.length === 7) setScheduleGrid(parsedGrid);
      } catch(e) {}
    }
    if (localStorage.getItem("callToAction")) setCallToAction(normalizeCallToAction(localStorage.getItem("callToAction")));

    // 🌟 ដាក់កូដនេះនៅខាងក្នុង useEffect ទើបមិនគាំង Infinite Loop
    const savedPlatforms = localStorage.getItem("platforms");
    if (savedPlatforms) {
      try { setPlatforms(JSON.parse(savedPlatforms)); } catch(e) {}
    } else {
      setPlatforms({ 
        facebook: true, 
        instagram: false, 
        audienceNetwork: false, 
        messenger: true, 
        whatsapp: false, 
        threads: false 
      });
    }

    const savedDetailed = localStorage.getItem("detailedPlacements");
    if (savedDetailed) {
      try { setDetailedPlacements(JSON.parse(savedDetailed)); } catch(e) {}
    }

    if (localStorage.getItem("selectedDatePreset")) {
      setSelectedDatePreset(localStorage.getItem("selectedDatePreset")!);
    }
  }, []);

  // 🌟 ១. ទាញយកទិន្នន័យ Campaign សម្រាប់តែពេលចូលផ្ទាំង MANAGE ប៉ុណ្ណោះ
  useEffect(() => {
    if (selectedAdAccount && activeTab === "MANAGE") {
      fetchCampaigns();
    }
  }, [selectedAdAccount, selectedDatePreset, activeTab]);

  // 🌟 ២. ទាញយកទឹកប្រាក់ជំពាក់ (Billing) ជានិច្ច មិនថាបងស្ថិតនៅផ្ទាំងណាក៏ដោយ (Global)
  useEffect(() => {
    if (selectedAdAccount && isFbConnected) {
      fetchBillingInfo();
    }
  }, [selectedAdAccount, isFbConnected]);

  // 🌟 1. ទាញយក Posts ដោយមានប្រព័ន្ធ Cache (រក្សាទុកក្នុង localStorage កុំឱ្យទាញញឹកញាប់ពេក)
  useEffect(() => {
    if (!selectedPage) return;
    localStorage.setItem("selectedPage", selectedPage);
    const pageInfo = pages.find(p => p.id === selectedPage);
    if (!pageInfo) return;
    setPostsNextCursor(null);

    // ⚡ 1. FAST CACHE: បង្ហាញ Post ពី Cache ភ្លាមៗក្នុង 0 វិនាទី (បើកមកឃើញភ្លាម មិនបាច់រង់ចាំ Loading យូរពី Facebook)
    const cacheKey = `cached_posts_${selectedPage}`;
    const cachedData = localStorage.getItem(cacheKey);
    let hasLoadedFromCache = false;

    if (cachedData) {
      try {
        const parsedPosts = JSON.parse(cachedData);
        if (parsedPosts && parsedPosts.length > 0) {
          setPosts(parsedPosts);
          hasLoadedFromCache = true;
          const savedPost = localStorage.getItem("selectedPost");
          if (savedPost && parsedPosts.find((p: any) => p.id === savedPost)) {
            setSelectedPost(savedPost);
          } else {
            setSelectedPost(parsedPosts[0].id);
          }
        }
      } catch (e) {
        console.error("Parse cached posts error:", e);
      }
    }

    // 🚀 2. BACKGROUND AUTO-SYNC: ទាញយក Post ថ្មីៗស្ងាត់ៗពី Facebook API មក Update Cache
    if (!hasLoadedFromCache) {
      setFetchingPosts(true);
    }
    const userToken = isFbConnected ? 'server' : '';
    
    authFetch('/api/posts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ 
        pageId: pageInfo.id, 
        pageToken: pageInfo.access_token,
        access_token: userToken 
      })
    }).then(res => res.json()).then(data => {
      setFetchingPosts(false);
      
      if (data.success && data.posts && data.posts.length > 0) {
        setPosts(data.posts);
        setPostsNextCursor(data.nextCursor || null);
        
        // 💾 រក្សាទុកចូលក្នុង localStorage (Cache) ទុកប្រើប្រាស់លើកក្រោយភ្លាមៗ
        localStorage.setItem(cacheKey, JSON.stringify(data.posts));

        const savedPost = localStorage.getItem("selectedPost");
        if (savedPost && data.posts.find((p: any) => p.id === savedPost)) {
          setSelectedPost(savedPost);
        } else if (!hasLoadedFromCache) {
          setSelectedPost(data.posts[0].id);
          localStorage.setItem("selectedPost", data.posts[0].id);
        }
      }
    }).catch((err) => {
      console.error("Fetch Posts Error:", err);
      setFetchingPosts(false);
    });
  }, [selectedPage, pages]);

  // 🔄 Refresh posts & live engagement counts whenever the Select Posts modal opens or user clicks Refresh
  const refreshPostsEngagement = async (resetPagination = false) => {
    if (!selectedPage) return;
    const pageInfo = pages.find(p => p.id === selectedPage);
    if (!pageInfo) return;
    const userToken = isFbConnected ? 'server' : '';
    try {
      const res = await authFetch('/api/posts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pageId: pageInfo.id,
          pageToken: pageInfo.access_token,
          access_token: userToken
        })
      });
      const data = await res.json();
      if (data.success && data.posts && data.posts.length > 0) {
        if (resetPagination) {
          setPosts(data.posts);
          setPostsNextCursor(data.nextCursor || null);
          localStorage.setItem(`cached_posts_${selectedPage}`, JSON.stringify(data.posts));
        } else {
          setPosts(prev => {
            const freshIds = new Set(data.posts.map((p: any) => p.id));
            const olderExtra = prev.filter((p: any) => p?.id && !freshIds.has(p.id));
            const merged = [...data.posts, ...olderExtra];
            try {
              localStorage.setItem(`cached_posts_${selectedPage}`, JSON.stringify(merged.slice(0, 100)));
            } catch {}
            return merged;
          });
          setPostsNextCursor(prevCursor => prevCursor || data.nextCursor || null);
        }
      }
    } catch (err) {
      console.error("Refresh Posts Engagement Error:", err);
    }
  };

  // 📜 Infinite Scroll: ទាញយក Post បន្ថែមទៀតពេលអូស Mouse ចុះដល់បាតតារាង
  const loadMorePosts = async () => {
    if (!selectedPage || !postsNextCursor || loadingMorePostsRef.current || fetchingPosts) return;
    const pageInfo = pages.find(p => p.id === selectedPage);
    if (!pageInfo) return;

    loadingMorePostsRef.current = true;
    setLoadingMorePosts(true);
    const userToken = isFbConnected ? 'server' : '';

    try {
      const res = await authFetch('/api/posts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pageId: pageInfo.id,
          pageToken: pageInfo.access_token,
          access_token: userToken,
          after: postsNextCursor
        })
      });
      const data = await res.json();
      if (data.success && Array.isArray(data.posts) && data.posts.length > 0) {
        setPosts(prev => {
          const existingIds = new Set(prev.map((p: any) => p.id));
          const appended = data.posts.filter((p: any) => p?.id && !existingIds.has(p.id));
          const combined = [...prev, ...appended];
          try {
            localStorage.setItem(`cached_posts_${selectedPage}`, JSON.stringify(combined.slice(0, 100)));
          } catch {}
          return combined;
        });
        setPostsNextCursor(data.nextCursor || null);
      } else {
        setPostsNextCursor(null);
      }
    } catch (err) {
      console.error("Load More Posts Error:", err);
    } finally {
      loadingMorePostsRef.current = false;
      setLoadingMorePosts(false);
    }
  };

  useEffect(() => {
    if (isPostMenuOpen) {
      refreshPostsEngagement(false);
    }
  }, [isPostMenuOpen]);

  const isBudgetError = budgetType === "LIFETIME" && Number(budget) < Number(duration);

  // 🌟 1. Function សម្រាប់កំណត់ស្តង់ដារ Boost រូបភាព (ដក Alert ចេញ)
  const handleBoostPhotos = () => {
    const newPlatforms = { facebook: true, instagram: false, audienceNetwork: false, messenger: true, whatsapp: false, threads: false };
    const newDetailed = {
      fb_feed: true, fb_profile: true, ig_feed: false, ig_profile: false, fb_marketplace: true, fb_right_col: false, ig_explore: false, fb_business: false, threads_feed: false, fb_notifications: false,
      ig_stories: false, fb_stories: false, msg_stories: false, ig_reels: false, fb_reels: false, wa_status: false,
      instream_reels: false, fb_reels_ads: false,
      fb_search: false, ig_search: false,
      wa_messages: false,
      an_native: false, an_rewarded: false
    };

    setPlacementType("MANUAL"); localStorage.setItem("placementType", "MANUAL");
    setDeviceType("MOBILE"); localStorage.setItem("deviceType", "MOBILE");
    setPlatforms(newPlatforms); localStorage.setItem("platforms", JSON.stringify(newPlatforms));
    setDetailedPlacements(newDetailed); localStorage.setItem("detailedPlacements", JSON.stringify(newDetailed));

    setPresetModalOpen('none'); // បិទ Modal ពេលជោគជ័យ
  };

  // 🌟 2. Function សម្រាប់កំណត់ស្តង់ដារ Boost វីដេអូ (ដក Alert ចេញ)
  const handleBoostVideos = () => {
    const newPlatforms = { facebook: true, instagram: false, audienceNetwork: false, messenger: true, whatsapp: false, threads: false };
    const newDetailed = {
      fb_feed: true, fb_profile: true, ig_feed: false, ig_profile: false, fb_marketplace: true, fb_right_col: false, ig_explore: false, fb_business: false, threads_feed: false, fb_notifications: false,
      ig_stories: false, fb_stories: true, msg_stories: true, ig_reels: false, fb_reels: true, wa_status: false,
      instream_reels: false, fb_reels_ads: false,
      fb_search: false, ig_search: false,
      wa_messages: false,
      an_native: false, an_rewarded: false
    };

    setPlacementType("MANUAL"); localStorage.setItem("placementType", "MANUAL");
    setDeviceType("MOBILE"); localStorage.setItem("deviceType", "MOBILE");
    setPlatforms(newPlatforms); localStorage.setItem("platforms", JSON.stringify(newPlatforms));
    setDetailedPlacements(newDetailed); localStorage.setItem("detailedPlacements", JSON.stringify(newDetailed));

    setPresetModalOpen('none'); // បិទ Modal ពេលជោគជ័យ
  };

  // 🌟 មុខងារ Restart Placements ឱ្យត្រឡប់ទៅទម្រង់ដើម
  const handleResetPlacements = () => {
    if (!confirm("តើបងពិតជាចង់ Restart ការកំណត់ Placements ទាំងអស់ឱ្យត្រឡប់ទៅដើមវិញមែនទេ?")) return;
    
    localStorage.removeItem("placementType");
    localStorage.removeItem("platforms");
    localStorage.removeItem("detailedPlacements");
    localStorage.removeItem("deviceType");

    setPlacementType("ADVANTAGE");
    setDeviceType("MOBILE"); 
    setPlatforms({ facebook: true, instagram: false, audienceNetwork: false, messenger: true, whatsapp: false, threads: false });
    setDetailedPlacements({
      fb_feed: true, fb_profile: true, ig_feed: true, ig_profile: true, fb_marketplace: true, fb_right_col: true, ig_explore: true, fb_business: true, threads_feed: true, fb_notifications: true,
      ig_stories: true, fb_stories: true, msg_stories: true, ig_reels: true, fb_reels: true, wa_status: false,
      instream_reels: true, fb_reels_ads: true, fb_search: true, ig_search: true, wa_messages: false, an_native: true, an_rewarded: true
    });

    alert("🔄 បាន Restart ការកំណត់ Placements ត្រឡប់ទៅទម្រង់ដើមវិញដោយជោគជ័យ!");
  };

  const handleAutoBoost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPost) return alert("⚠️ សូមជ្រើសរើស Post ណាមួយជាមុនសិន!");
    if (isBudgetError) {
      return alert(`🛑 កំហុសថវិកា៖ ហ្វេសប៊ុកទាមទារយ៉ាងហោចណាស់ 1$ ក្នុងមួយថ្ងៃ។`);
    }

    setLoading(true);

    let finalPostId = selectedPost;
    const selectedPostObj = posts.find(p => p.id === selectedPost);

    if (selectedPostObj?.isDraft) {
       try {
          const pageInfo = pages.find(p => p.id === selectedPage);
          const formData = new FormData();
          formData.append("pageId", selectedPage);
          formData.append("message", selectedPostObj.message || "");
          
          if (selectedPostObj.file) {
            formData.append("file", selectedPostObj.file);
          } else if (selectedPostObj.full_picture && !selectedPostObj.full_picture.startsWith('blob:')) {
            formData.append("imageUrl", selectedPostObj.full_picture);
          }

          const postRes = await authFetch('/api/create-post', {
            method: 'POST',
            body: formData
          });
          const postData = await postRes.json();
          
          if (postData.success) {
             finalPostId = postData.postId;
             setPosts(prev => prev.map(p => p.id === selectedPost ? { ...p, id: finalPostId, isDraft: false } : p));
             setSelectedPost(finalPostId);
             localStorage.setItem("selectedPost", finalPostId);

             await new Promise(resolve => setTimeout(resolve, 3000));
          } else {
             setLoading(false);
             return alert("❌ បរាជ័យក្នុងការបង្កើត Post ចូល Page:\n" + postData.error);
          }
       } catch (err) {
          setLoading(false);
          return alert("❌ មានបញ្ហាតភ្ជាប់ទៅកាន់ Server ពេលបង្កើត Post!");
       }
    }
    
    // 🌟 1. ទាញយក Token និង Ad Account ID ពី localStorage ផ្ទាល់
    const clientToken = isFbConnected ? 'server' : '';
    const adAccountId = selectedAdAccount || localStorage.getItem('selectedAdAccount');

    if (!clientToken) {
      setLoading(false);
      return alert("❌ រកមិនឃើញ Token ទេ សូម Login ជាមួយ Facebook ជាមុនសិន!");
    }

    // 🌟 2. បញ្ចូល access_token និង adAccountId ទៅក្នុង boostData
    const boostData = {
      campaignName, adsetName, adName,
      pageId: selectedPage, postUrl: finalPostId,
      objective, conversionLocation, performanceGoal,
      callToAction: normalizeCallToAction(callToAction), 
      ageMin, ageMax, gender, location, targeting, 
      placementType, deviceType, osType, wifiOnly, platforms, detailedPlacements,
      budgetType, budget, duration,
      startTime:
        useCustomScheduleDates && customStartDateTime && !Number.isNaN(new Date(customStartDateTime).getTime())
          ? new Date(customStartDateTime).toISOString()
          : undefined,
      endTime:
        useCustomScheduleDates && customEndDateTime && !Number.isNaN(new Date(customEndDateTime).getTime())
          ? new Date(customEndDateTime).toISOString()
          : undefined,
      scheduleEnabled, scheduleStartHour, scheduleEndHour, scheduleDays, scheduleGrid,
      access_token: clientToken,      // 👈 បញ្ជូន Token របស់អតិថិជនទៅជាមួយ
      adAccountId: adAccountId        // 👈 បញ្ជូន Ad Account ID ទៅជាមួយ
    };

    try {
      const response = await authFetch('/api/boost', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(boostData),
      });
      const data = await response.json();
      
      if(data.success) {
        setLoading(false);
        setTimeout(() => {
          setIsSuccessModal(true);
        }, 150);

        // 🚀 ផ្ញើសារ Alert តាម Telegram ពេល Boost ជោគជ័យ និងកត់ត្រា Ad ID ចូល pending_review_ads
        try {
          const clientChatId = typeof window !== 'undefined' ? localStorage.getItem('client_telegram_chat_id') : null;
          const allowBoostAlert = typeof window !== 'undefined' ? (localStorage.getItem('client_alert_boost') !== 'false') : true;
          const activeBotToken = typeof window !== 'undefined' ? (localStorage.getItem('system_telegram_bot_token') || undefined) : undefined;
          const pageObj = pages.find((p: any) => String(p.id) === String(selectedPage));
          const pageTitle = pageObj?.name || 'Facebook Page';

          // កត់ត្រាទុកក្នុង Pending Review Ads ដើម្បីត្រួតពិនិត្យពេល Facebook Approved
          if (data.adId) {
            let pendingAds: any[] = [];
            try {
              const storedPending = localStorage.getItem('pending_review_ads');
              if (storedPending) pendingAds = JSON.parse(storedPending);
            } catch (e) {}

            pendingAds.push({
              id: String(data.adId),
              campaignId: data.campaignId,
              campaignName: campaignName || 'Auto Boost Campaign',
              adName: adName || 'Ad - Final',
              pageName: pageTitle,
              budget: budget,
              createdAt: new Date().toISOString()
            });

            localStorage.setItem('pending_review_ads', JSON.stringify(pendingAds.slice(-50)));
          }

          // ផ្ញើសារជូនដំណឹង Boost ជោគជ័យទៅ Telegram
          const boostAlertPayload = {
            campaignName: campaignName || 'Auto Boost Campaign',
            adName: adName || 'Ad - Final',
            adId: data.adId ? String(data.adId) : undefined,
            pageName: pageTitle,
            budget: budget,
            budgetType: budgetType === 'DAILY' ? 'ថ្ងៃ (Daily)' : 'ពេញមួយយុទ្ធនាការ (Lifetime)'
          };

          if (clientChatId && allowBoostAlert) {
            authFetch('/api/telegram', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ action: 'boost_success', chatId: clientChatId, botToken: activeBotToken, payload: boostAlertPayload })
            }).catch(() => {});
          }

          // ផ្ញើជូន Admin
          authFetch('/api/telegram', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'boost_success', botToken: activeBotToken, payload: boostAlertPayload })
          }).catch(() => {});
        } catch (tgErr) {
          console.error("Telegram Boost Notify Error:", tgErr);
        }
      } else {
        setLoading(false);
        
        // 🌟 ឆែកមើល Error រឿងអត់មានប៊ូតុង ឬ Invalid Creative
        if (data.error && (data.error.includes("ប៊ូតុង") || data.error.includes("Creative") || data.error.includes("message"))) {
          
          // 🌟 ប្រើប្រាស់ Link ចូលទៅកាន់ Facebook Page ផ្ទាល់ (ធានាថាមិន Error 100%)
        const pageIdClean = selectedPage; 
        
        // ទម្រង់ Link ស្តង់ដាររបស់ Facebook Page
        const directPostUrl = `https://www.facebook.com/${pageIdClean}`;
        
        setCustomError("⚠️ ផុសនេះមានបញ្ហា (ឧ. ជារូបភាពច្រើនសន្លឹក មិនអាចដាក់ប៊ូតុង Send Message បាន)។\n\nសូមចុច OK ដើម្បីបើកទៅកាន់ Facebook Page របស់បង រួចធ្វើការកែសម្រួល Post នោះជាការស្រេច!");
        setErrorActionUrl(directPostUrl);

        } else {
          alert("❌ បរាជ័យពី Facebook ក្នុងការ Boost:\n\n" + data.error);
        }
      }
    } catch (error) {
      setLoading(false);
      alert("❌ មានបញ្ហាតភ្ជាប់ទៅកាន់ Server ពេល Boost!");
    }
  };

  const handleDeleteCampaigns = async () => {
    if (selectedCampaigns.length === 0) return;
    if (!confirm(`តើអ្នកពិតជាចង់លុប Campaign ចំនួន ${selectedCampaigns.length} នេះមែនទេ? (លុបហើយមិនអាចទាញមកវិញបានទេ)`)) return;
    
    setLoadingCampaigns(true);
    try {
      for (const id of selectedCampaigns) {
         await authFetch(`/api/campaigns?id=${id}`, { method: 'DELETE' });
      }
      alert("✅ លុបបានជោគជ័យ!");
      fetchCampaigns();
    } catch (err) {
      alert("❌ មានបញ្ហាក្នុងការលុប");
      setLoadingCampaigns(false);
    }
  };

  const handleDeleteSingleCampaign = async (id: string, name: string) => {
    if (!confirm(`តើអ្នកពិតជាចង់លុប Campaign "${name}" នេះមែនទេ?`)) return;
    setCampaignsList(prev => prev.filter(c => c.id !== id));
    try {
      await authFetch(`/api/campaigns?id=${id}`, { method: 'DELETE' });
    } catch (err) {
      fetchCampaigns(); 
    }
  };

  // 🌟 បន្ថែម State សម្រាប់ចងចាំ Ad Sets ដែលបានជ្រើសរើស
  const [selectedAdSets, setSelectedAdSets] = useState<string[]>(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("selectedAdSets");
      if (saved) try { return JSON.parse(saved); } catch(e) {}
    }
    return [];
  });

  useEffect(() => {
    if (typeof window !== "undefined") {
      localStorage.setItem("selectedAdSets", JSON.stringify(selectedAdSets));
    }
  }, [selectedAdSets]);

  // 🌟 ១. Function ប្ដូរ Status (Off/On) របស់ Campaign
  // 🌟 1. មុខងារប្ដូរ Status របស់ Campaign ព្រមទាំងមាន Toast ដំណឹងជោគជ័យ
const handleToggleStatus = async (id: string, currentStatus: string) => {
  const newStatus = currentStatus === 'ACTIVE' ? 'PAUSED' : 'ACTIVE';
  
  // ធ្វើការ Update លើ UI ទុកមុនភ្លាមៗឱ្យរហ័ស
  setCampaignsList(prev => prev.map(c => c.id === id ? { ...c, status: newStatus, effective_status: newStatus } : c));

  try {
    const clientToken = isFbConnected ? 'server' : '';
    const res = await authFetch('/api/campaigns', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ 
        id, 
        status: newStatus,
        access_token: clientToken 
      })
    });
    
    const data = await res.json();
    if (data.success) {
      showToast(`✅ បាន${newStatus === 'ACTIVE' ? 'បើក (Active)' : 'បិទ (Paused)'} Campaign ដោយជោគជ័យ!`, "success");
    } else {
      alert("❌ Facebook បដិសេធការប្ដូរ Status:\n\n" + (data.error || "Unknown error"));
      fetchCampaigns();
    }
  } catch (error) {
    console.error("Error toggling status:", error);
    alert("❌ មានបញ្ហាតភ្ជាប់ទៅកាន់ Server!");
    fetchCampaigns();
  }
};

// 🌟 2. មុខងារប្ដូរ Status របស់ Ad ព្រមទាំងមាន Toast ដំណឹងជោគជ័យ
const handleToggleAdStatus = async (adId: string, currentStatus: string) => {
  const newStatus = currentStatus === 'ACTIVE' ? 'PAUSED' : 'ACTIVE';
  
  // ធ្វើការ Update លើ UI ទុកមុនភ្លាមៗឱ្យរហ័ស
  setAdsList(prev => prev.map(ad => ad.id === adId ? { ...ad, status: newStatus, effective_status: newStatus } : ad));

  try {
    const token = isFbConnected ? 'server' : '';

    const res = await authFetch('/api/ads', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ 
        id: adId, 
        status: newStatus,
        access_token: token 
      })
    });
    const data = await res.json();
    if (data.success) {
      showToast(`✅ បាន${newStatus === 'ACTIVE' ? 'បើក (Active)' : 'បិទ (Paused)'} Ad ដោយជោគជ័យ!`, "success");
    } else {
      alert("❌ បរាជ័យក្នុងការប្ដូរ Status របស់ Ad: " + data.error);
      fetchAds();
    }
  } catch (error) {
    console.error("Error toggling ad status:", error);
    fetchAds();
  }
};

const handleDeleteItem = async (targetId: string, itemName: string) => {
  if (!confirm(`តើបងពិតជាចង់លុប "${itemName || 'ធាតុនេះ'}" នេះមែនទេ?`)) return;
  try {
    if (!isFbConnected) {
      alert("⚠️ សូម Connect Facebook ជាមុនសិន!");
      return;
    }

    const res =
      activeManageTab === 'CAMPAIGNS'
        ? await authFetch(`/api/campaigns?id=${targetId}`, {
            method: 'DELETE',
          })
        : await fbGraphFetch(`${targetId}`, {
            method: 'DELETE',
          });
    const data = await res.json();

    if (res.ok || data.success) {
      showToast("✅ បានលុបជួរនេះដោយជោគជ័យ!", "success");
      
      if (activeManageTab === 'CAMPAIGNS' && typeof fetchCampaigns === 'function') fetchCampaigns();
      else if (activeManageTab === 'ADSETS' && typeof fetchAdsets === 'function') fetchAdsets();
      else if (activeManageTab === 'ADS' && typeof fetchAds === 'function') fetchAds();
    } else {
      alert("❌ Facebook បដិសេធ: " + (data.error?.message || "Unknown error"));
    }
  } catch(e: any) {
    alert("❌ Error: " + e.message);
  }
};

  const handleDeleteSingleAdSet = async (adsetId: string, adsetName: string) => {
  if (!confirm(`តើបងពិតជាចង់លុប Ad Set "${adsetName}" នេះមែនទេ?`)) return;
  try {
    if (!isFbConnected) {
      alert("⚠️ សូម Connect Facebook ជាមុនសិន!");
      return;
    }

    const res = await fbGraphFetch(`${adsetId}`, {
      method: 'DELETE'
    });
    const data = await res.json();

    if (res.ok || data.success) {
      showToast("✅ បានលុប Ad Set ដោយជោគជ័យ!", "success");
      if (typeof fetchAdsets === 'function') fetchAdsets();
    } else {
      alert("❌ Facebook បដិសេធ: " + (data.error?.message || "Unknown error"));
    }
  } catch (err: any) {
    alert("❌ Error: " + err.message);
  }
};

  // 🚀 មុខងារសម្រាប់ប៊ូតុង Duplicate ធំខាងលើ (គាំទ្រទាំង Campaigns, Ad sets និង Ads ១០០%)
  const handleDuplicate = async () => {
    // មុខងារជំនួយ៖ ស្វែងរកជួរដែលកំពុងធីក (Tick) ជាក់ស្ដែងនៅលើតារាងបច្ចុប្បន្ន
    const getTickedItemFromTable = (list: any[], selectedIds: string[]) => {
      if (!list || list.length === 0) return null;

      // ១. ឆែកមើលប្រអប់ Checkbox ដែលបានធីកជាក់ស្ដែងនៅលើអេក្រង់មុនគេ
      if (typeof document !== "undefined") {
        const rows = document.querySelectorAll("tbody tr");
        for (let i = 0; i < rows.length; i++) {
          const cb = rows[i].querySelector('input[type="checkbox"]') as HTMLInputElement;
          if (cb && cb.checked && list[i]) {
            return list[i];
          }
        }
      }

      // ២. បើរកតាមអេក្រង់មិនឃើញ ឆែករកតាមរយៈ State ដែលត្រូវគ្នាជាមួយតារាងបច្ចុប្បន្ន
      const matchedItems = list.filter(item =>
        selectedIds.some(id => String(id) === String(item.id))
      );
      if (matchedItems.length > 0) {
        return matchedItems[matchedItems.length - 1];
      }

      return null;
    };

    // =========================================================
    // 1. បើកំពុងនៅផ្ទាំង CAMPAIGNS -> បើកផ្ទាំង Duplicate Campaign
    // =========================================================
    if (activeManageTab === 'CAMPAIGNS') {
      const targetCamp = getTickedItemFromTable(campaignsList, selectedCampaigns);
      if (!targetCamp) {
        alert("⚠️ សូមធីក (Tick) ជ្រើសរើស Campaign យ៉ាងហោចណាស់មួយពីក្នុងតារាងជាមុនសិន!");
        return;
      }

      setCampaignName(`${targetCamp.name || 'Campaign'} - Copy`);
      if (targetCamp.daily_budget) {
        setBudgetType("DAILY");
        setBudget((Number(targetCamp.daily_budget) / 100).toString());
      } else if (targetCamp.lifetime_budget) {
        setBudgetType("LIFETIME");
        setBudget((Number(targetCamp.lifetime_budget) / 100).toString());
      }
      setIsAdDuplicateModalOpen(true);
    } 
    // =========================================================
    // 2. បើកំពុងនៅផ្ទាំង ADSETS -> បើកផ្ទាំង Duplicate Ad Set
    // =========================================================
    else if (activeManageTab === 'ADSETS') {
      const targetAdSet = getTickedItemFromTable(adsetsList, selectedAdSets);
      if (!targetAdSet) {
        alert("⚠️ សូមធីក (Tick) ជ្រើសរើស Ad Set យ៉ាងហោចណាស់មួយពីក្នុងតារាងជាមុនសិន!");
        return;
      }

      setOriginalAdId(targetAdSet.id);
      setDuplicateAdName(`${targetAdSet.name || 'Ad Set'} - Copy`);
      if (!duplicatePostId && (selectedPost || posts[0]?.id)) {
        setDuplicatePostId(selectedPost || posts[0]?.id || "");
      }

      // ទាញយក Post ID ដើមរបស់ Ad Set នោះមកបង្ហាញក្នុងប្រអប់ជាស្រេច (តាម Server Proxy)
      if (isFbConnected) {
        fbGraphFetch(`${targetAdSet.id}/ads?fields=creative{effective_object_story_id,object_story_id}&limit=1`)
          .then(r => r.json())
          .then(d => {
            const storyId = d?.data?.[0]?.creative?.effective_object_story_id || d?.data?.[0]?.creative?.object_story_id;
            if (storyId) setDuplicatePostId(storyId);
          })
          .catch(() => {});
      }

      setIsSingleAdDuplicateModalOpen(true);
    } 
    // =========================================================
    // 3. បើកំពុងនៅផ្ទាំង ADS -> បើកផ្ទាំង Duplicate Ads (ចម្លងតែ Ad)
    // =========================================================
    else if (activeManageTab === 'ADS') {
      const targetAdData = getTickedItemFromTable(adsList, selectedAds);
      if (!targetAdData) {
        alert("⚠️ សូមធីក (Tick) ជ្រើសរើស Ad យ៉ាងហោចណាស់មួយពីក្នុងតារាង Ads ជាមុនសិន!");
        return;
      }

      setOriginalAdId(targetAdData.id);
      setDuplicateAdName(`${targetAdData.name || 'Ad'} - Copy`);

      const creativeId = targetAdData.creative?.effective_object_story_id || targetAdData.creative?.object_story_id;
      if (creativeId) {
        setDuplicatePostId(creativeId);
      }

      setIsSingleAdDuplicateModalOpen(true);
    }
  };

  const handleOpenAdSetDuplicateModal = (adsetItem: any) => {
  setSelectedAdSetForDupe(adsetItem);
  setAdSetDupeForm({
    newAdSetName: `${adsetItem.name || 'AdSet'} - Copy`,
    ageMin: adsetItem.targeting?.age_min || '18',
    ageMax: adsetItem.targeting?.age_max || '40',
    gender: 'ALL',
    targeting: '',
    adName: 'Ad - Final - Copy',
    postUrl: '',
    callToAction: 'SEND_MESSAGE'
  });
  setIsAdSetDupeModalOpen(true);
};

const handleExecuteAdSetDuplicateAdvanced = async () => {
  // 🌟 ទាញយកតម្លៃមកត្រួតពិនិត្យ និងការពារការខ្វះខាត
  const clientToken = isFbConnected ? 'server' : '';
  const adAccountIdClean = selectedAdAccount || localStorage.getItem('selectedAdAccount');
  const campId = selectedCampaigns?.[0] || selectedAdSetForDupe?.campaign_id;
  const adSetId = selectedAdSetForDupe?.id;

  if (!clientToken || !adAccountIdClean || !campId || !adSetId) {
    alert("❌ បរាជ័យ៖ ប្រព័ន្ធរកមិនឃើញ Token, Ad Account ID, Campaign ID ឬ AdSet ID ទេ! សូមជ្រើសរើស Campaign ឬ Ad Set ម្តងទៀត។");
    return;
  }

  setIsExecutingAdSetDupe(true);
  try {
    const res = await authFetch('/api/adsets/duplicate-advanced', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        campaignId: campId,
        originalAdSetId: adSetId,
        newAdSetName: adSetDupeForm.newAdSetName,
        ageMin: adSetDupeForm.ageMin,
        ageMax: adSetDupeForm.ageMax,
        gender: adSetDupeForm.gender,
        targeting: adSetDupeForm.targeting,
        adName: adSetDupeForm.adName,
        postUrl: adSetDupeForm.postUrl,
        callToAction: adSetDupeForm.callToAction,
        access_token: clientToken,
        adAccountId: adAccountIdClean
      })
    });
    
    const data = await res.json();
    if (!data.success) throw new Error(data.error);

    showToast("🎉 Duplicate Ad Set & Ads បានជោគជ័យ ១០០%!", "success");
    setIsAdSetDupeModalOpen(false);
    if (typeof fetchAdsets === 'function') fetchAdsets();
  } catch (err: any) {
    alert(`❌ បរាជ័យ: ${err.message}`);
  } finally {
    setIsExecutingAdSetDupe(false);
  }
};

const handleExecuteDuplicate = async () => {
  try {
    if (!selectedAds || selectedAds.length === 0) {
      alert("⚠️ សូមជ្រើសរើស Ad យ៉ាងហោចណាស់មួយ!");
      return;
    }

    if (!duplicatePostId || duplicatePostId.trim() === "") {
      alert("⚠️ សូមជ្រើសរើស Post ថ្មីមួយជាមុនសិន មុននឹងចុច Publish!");
      return;
    }

    const targetAdItem = adsList.find(a => a.id === selectedAds[0]);
    const clientToken = isFbConnected ? 'server' : '';

    showToast("⏳ កំពុងដំណើរការ Duplicate Ad ទៅកាន់ Facebook...", "info");

    // ហៅទៅកាន់ API Backend របស់យើង
    const res = await authFetch('/api/duplicate-advanced', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'AD',
        originalAdId: targetAdItem?.id,
        adsetId: targetAdItem?.adset_id || targetAdItem?.adrol_id,
        newName: duplicateAdName,
        newPostId: duplicatePostId, // 🌟 Post ID ថ្មីដែលបានជ្រើសរើសពីប្រអប់ Select Post
        pageId: selectedPage,
        access_token: clientToken,
        adAccountId: selectedAdAccount
      })
    });

    const result = await res.json();

    if (!result.success) {
      throw new Error(result.error || "Failed to duplicate ad");
    }

    alert("🎉 ជោគជ័យ! Ad ត្រូវបាន Duplicate រួចរាល់ហើយ។");
    setIsSingleAdDuplicateModalOpen(false);
    // Refresh តារាងទិន្នន័យឡើងវិញនៅទីនេះបើមាន
  } catch (err: any) {
    alert("❌ បរាជ័យ: " + err.message);
  }
};

  // 🌟 មុខងារ Duplicate Ads៖ បង្កើតចេញតែលើផ្ទាំង Ads មួយគត់ (គាំទ្រការបំពាក់ប៊ូតុង Send Message ស្វ័យប្រវត្តិលើ Server)
const executeAdDuplicateWithPost = async () => {
  const finalPostId = duplicatePostId || selectedPost;

  if (!finalPostId) {
    alert("⚠️ សូមជ្រើសរើស Post ណាមួយជាមុនសិន!");
    return;
  }

  setIsExecutingAdDuplicate(true);
  try {
    const clientToken = isFbConnected ? 'server' : '';
    const adAccountIdClean = (selectedAdAccount || localStorage.getItem('selectedAdAccount') || '').replace('act_', '');

    if (!clientToken || !adAccountIdClean) {
      throw new Error("រកមិនឃើញ Token ឬ Ad Account ID ទេ!");
    }

    const cleanPostIdStr = String(finalPostId).trim();
    const matchedPostObj = posts.find(p => p.id === cleanPostIdStr);
    const postSnapshot = matchedPostObj
      ? {
          message: matchedPostObj.message || '',
          story: matchedPostObj.story || '',
          full_picture: matchedPostObj.full_picture || '',
          status_type: matchedPostObj.status_type || '',
          attachments: matchedPostObj.attachments || null,
        }
      : undefined;

    let payload: Record<string, any>;

    if (activeManageTab === 'ADSETS') {
      const targetAdSetItem = adsetsList.find(a => a.id === originalAdId) || adsetsList[0];
      if (!targetAdSetItem) {
        throw new Error("រកមិនឃើញទិន្នន័យ Ad Set ដើមទេ!");
      }
      payload = {
        type: 'ADSET',
        originalAdSetId: targetAdSetItem.id,
        newName: duplicateAdName || `${targetAdSetItem.name || 'Ad Set'} - Copy`,
        newPostId: cleanPostIdStr,
        postSnapshot,
        pageId: selectedPage,
        statusOption: 'ACTIVE',
        access_token: clientToken,
        adAccountId: adAccountIdClean,
      };
    } else {
      const targetAdItem = adsList.find(a => a.id === originalAdId) || adsList[0];
      if (!targetAdItem) {
        throw new Error("រកមិនឃើញទិន្នន័យ Ad ដើមទេ!");
      }
      payload = {
        type: 'AD',
        originalAdId: targetAdItem.id,
        adsetId: targetAdItem.adset_id,
        newName: duplicateAdName || `${targetAdItem.name || 'Ad'} - Copy`,
        newPostId: cleanPostIdStr,
        postSnapshot,
        pageId: selectedPage,
        statusOption: 'ACTIVE',
        access_token: clientToken,
        adAccountId: adAccountIdClean,
      };
    }

    const res = await authFetch('/api/duplicate-advanced', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();

    if (!res.ok || !data.success) {
      throw new Error(data.error || "មិនអាចបង្កើត Ad ជាមួយ Post នេះបានទេ");
    }

    // 🌟 បិទផ្ទាំង Pop-up និង Refresh តែតារាង Ads ឬ Ad Sets ប៉ុណ្ណោះ
    setIsSingleAdDuplicateModalOpen(false);

    if (activeManageTab === 'ADS') {
      showToast("🎉 បាន Duplicate Ad ថ្មីចូលក្នុងផ្ទាំង Ads ដោយជោគជ័យ (មិនប៉ះពាល់ Campaign/Ad Set)!", "success");
      if (typeof fetchAds === 'function') fetchAds();
    } else {
      showToast("🎉 Duplicate Ad Set បានជោគជ័យ!", "success");
      if (typeof fetchAdsets === 'function') fetchAdsets();
    }

  } catch (err: any) {
    alert("❌ បរាជ័យ: " + err.message);
  } finally {
    setIsExecutingAdDuplicate(false);
  }
};

// 🌟 Function បន្តដំណើរការ Duplicate Ad
const proceedDuplicateAd = async (adsetIdToUse: string, targetAdItem: any) => {
  setIsExecutingAdDuplicate(true);
  try {
    const clientToken = isFbConnected ? 'server' : '';
    const adAccountIdClean = selectedAdAccount || localStorage.getItem('selectedAdAccount');

    const res = await authFetch('/api/duplicate-advanced', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'AD', 
        originalAdId: targetAdItem.id,
        adsetId: adsetIdToUse,
        newName: duplicateAdName || `${targetAdItem.name || 'Ad'} - Copy`,
        newPostId: duplicatePostId,
        pageId: selectedPage,
        access_token: clientToken,
        adAccountId: adAccountIdClean
      })
    });

    const data = await res.json();
    if (!data.success) throw new Error(data.error);

    showToast("🎉 Duplicate Ad ថ្មីក្រោម Ad Set ដើមបានជោគជ័យ ១០០%!", "success");
    setIsSingleAdDuplicateModalOpen(false);
    if (typeof fetchAds === 'function') fetchAds();
  } catch (err: any) {
    alert("❌ បរាជ័យក្នុងការ Duplicate Ad: " + err.message);
  } finally {
    setIsExecutingAdDuplicate(false);
  }
};

// Helper សម្រាប់ឆែករក ID
const idOrMatch = (item: any, id: string) => {
  return item.id === id || item.ad_id === id;
};

  // 🌟 មុខងារលុបតែធាតុជាក់លាក់ដែលបាន Tick ឬលុបជួរដែលកំពុងជ្រើសរើសស្របតាម Tab នីមួយៗ
// 🌟 មុខងារលុបស្តង់ដារ Facebook 100%៖ Select លើប៉ុស្តិ៍ណា គឺលុបតែប៉ុស្តិ៍នោះក្នុង Tab បច្ចុប្បន្ន (ហាមប៉ះពាល់កន្លែងផ្សេងដាច់ខាត)
  const handleDeleteSelectedAds = async () => {
    let currentList: any[] = [];
    let stateSelectedIds: string[] = [];
    let tabLabel = "";

    // ១. កំណត់តារាងទិន្នន័យឱ្យចំតាម Tab បច្ចុប្បន្នដាច់ខាត
    if (activeManageTab === 'CAMPAIGNS') {
      currentList = campaignsList;
      stateSelectedIds = selectedCampaigns;
      tabLabel = "Campaign";
    } else if (activeManageTab === 'ADSETS') {
      currentList = adsetsList;
      stateSelectedIds = selectedAdSets;
      tabLabel = "Ad Set";
    } else if (activeManageTab === 'ADS') {
      currentList = adsList;
      stateSelectedIds = selectedAds;
      tabLabel = "Ad";
    }

    // ២. ចាប់យកតែជួរណាដែលបានធីក (Tick) ជាក់ស្ដែងនៅលើតារាងបច្ចុប្បន្នប៉ុណ្ណោះ
    const tickedItems: any[] = [];
    if (typeof document !== "undefined") {
      const rows = document.querySelectorAll("tbody tr");
      for (let i = 0; i < rows.length; i++) {
        const cb = rows[i].querySelector('input[type="checkbox"]') as HTMLInputElement;
        if (cb && cb.checked && currentList[i]) {
          tickedItems.push(currentList[i]);
        }
      }
    }

    // បើរកតាម DOM មិនឃើញ ផ្ទៀងផ្ទាត់តាម State ដែលមានក្នុងតារាងបច្ចុប្បន្ន
    const finalItemsToDelete = tickedItems.length > 0
      ? tickedItems
      : currentList.filter(item => stateSelectedIds.some(id => String(id) === String(item.id)));

    if (finalItemsToDelete.length === 0) {
      showToast(`⚠️ សូមធីក (Tick) ជ្រើសរើសប៉ុស្តិ៍នៅក្នុងផ្ទាំង ${tabLabel} យ៉ាងហោចណាស់មួយជាមុនសិន!`, "error");
      return;
    }

    // ៣. បើកផ្ទាំង Pop-up លុបដ៏ទំនើបបែប Glassmorphism & Cyber Red (ជំនួស Browser confirm ១០០%)
    setItemToDeleteData({
      type: activeManageTab as any,
      typeLabel: tabLabel,
      items: finalItemsToDelete.map(item => ({ id: String(item.id), name: item.name || tabLabel }))
    });
    setIsCustomDeleteModalOpen(true);
  };

  // 🌟 មុខងារទាញយក Ads និងចម្រាញ់បង្ហាញតែប៉ុស្តិ៍របស់ Ad Set ដែលបាន Select យ៉ាងជាក់លាក់ ១០០%
const fetchAds = async () => {
  let targetCampaignIds = selectedCampaigns;
  if (targetCampaignIds.length === 0 && campaignsList.length > 0) {
    targetCampaignIds = [campaignsList[0].id];
  }

  if (targetCampaignIds.length === 0) return;

  setLoadingAds(true);
  try {
    const token = isFbConnected ? 'server' : '';
    const tokenParam = token ? `&access_token=${token}` : '';
    const campIdsString = targetCampaignIds.join(',');
    
    let apiDatePreset = selectedDatePreset.toLowerCase();
    if (apiDatePreset === 'lifetime') apiDatePreset = 'maximum';
    
    const pageTokenParam = selectedPageData?.access_token ? `&page_access_token=${encodeURIComponent(selectedPageData.access_token)}` : '';
    const res = await authFetch(`/api/ads?campaignIds=${campIdsString}&datePreset=${apiDatePreset}${tokenParam}${pageTokenParam}`);
    const data = await res.json();
    
    if (data.success) {
      let fetchedAds = data.ads || [];

      // 🤖 ឆែករក Ad ដែលត្រូវ Facebook បដិសេធ ឬ Approved និងផ្ញើ Alert តាម Telegram (ប្រើ effective_status ពិតប្រាកដ)
      checkAdsReviewNotifications(fetchedAds);

      // ១. ផ្ទៀងផ្ទាត់យកតែ Ad Set ID ណាដែលកំពុងមានពិតប្រាកដក្នុងតារាង Ad Sets បច្ចុប្បន្ន (ការពារកុំឱ្យជាប់ ID ចាស់ដែលលុបរួច)
      const validSelectedAdSets = adsetsList.length > 0
        ? selectedAdSets.filter(id => adsetsList.some((as: any) => String(as.id) === String(id)))
        : selectedAdSets;

      // ២. បើមានការ Select លើ Ad Set ណាមួយ ត្រូវឆែករក adset_id ពិតប្រាកដរបស់ប៉ុស្តិ៍នីមួយៗ រួចបង្ហាញតែប៉ុស្តិ៍នោះ
      if (validSelectedAdSets.length > 0 && isFbConnected) {
        const adsWithAdSetId = await Promise.all(
          fetchedAds.map(async (ad: any) => {
            if (ad.adset_id) return ad;
            try {
              const r = await fbGraphFetch(`${ad.id}?fields=adset_id`);
              const d = await r.json();
              return { ...ad, adset_id: d.adset_id || "" };
            } catch {
              return ad;
            }
          })
        );

        // ត្រងយកតែប៉ុស្តិ៍ (Ad) ដែលស្ថិតក្រោម Ad Set ដែលបងបាន Select ប៉ុណ្ណោះ
        fetchedAds = adsWithAdSetId.filter((ad: any) =>
          validSelectedAdSets.some(selectedId => String(selectedId) === String(ad.adset_id))
        );
      }

      setAdsList(fetchedAds);
    } else {
      console.error("Error fetching ads:", data.error);
    }
  } catch (err) {
    console.error("Error fetching ads:", err);
  }
  setLoadingAds(false);
};

// 🌟 2. Function សម្រាប់ទាញយក Ad Sets ទាំងអស់ពី Campaigns ដែលបាន Select (គាំទ្រ Multi-selection)
const fetchAdsets = async () => {
  let targetIds = selectedCampaigns;
  if (targetIds.length === 0 && campaignsList.length > 0) {
    targetIds = [campaignsList[0].id];
  }

  if (targetIds.length === 0) return;

  setLoadingAdsets(true);
  try {
    const token = isFbConnected ? 'server' : '';
    const tokenParam = token ? `&access_token=${token}` : '';

    // 🌟 បញ្ជូន Campaign IDs ទាំងអស់ដែលបាន Select (គั่นដោយសញ្ញាក្បៀស ,)
    const campIdsString = targetIds.join(',');
    
    const res = await authFetch(`/api/adsets?campaignIds=${campIdsString}&datePreset=${selectedDatePreset}${tokenParam}`);
    const data = await res.json();
    
    if (data.success) {
      setAdsetsList(data.adsets || []);
    } else {
      console.error("Error fetching ad sets:", data.error);
    }
  } catch (err) {
    console.error("Error fetching ad sets:", err);
  }
  setLoadingAdsets(false);
};

  // 🌟 Auto fetch Ad Sets ពេលចូល Tab 'ADSETS'
  useEffect(() => {
    if (activeManageTab === 'ADSETS' && selectedCampaigns.length > 0) {
      fetchAdsets();
    }
  }, [activeManageTab, selectedCampaigns, selectedDatePreset]);

  // 🌟 ទាញយក Ads ដោយស្វ័យប្រវត្តិ នៅពេលប្ដូរមក Tab 'ADS' ឬពេលប្ដូរ Campaign / Ad Set ដែលបានជ្រើសរើស
  useEffect(() => {
    if (activeManageTab === 'ADS' && selectedCampaigns.length > 0) {
      fetchAds();
    }
  }, [activeManageTab, selectedCampaigns, selectedAdSets]);

  // 🔄 Background Poller ស្វ័យប្រវត្តិតាមដានស្ថានភាព Ad Approved ពី Facebook (រៀងរាល់ ៣០ វិនាទី, មិន reset interval)
  const pendingPollerRef = useRef({ fetchCampaigns, fetchAds, activeManageTab });
  useEffect(() => {
    pendingPollerRef.current = { fetchCampaigns, fetchAds, activeManageTab };
  });

  useEffect(() => {
    const checkPendingInterval = setInterval(() => {
      try {
        if (typeof window === 'undefined' || document.hidden) return;
        const stored = localStorage.getItem('pending_review_ads');
        const pending = stored ? JSON.parse(stored) : [];
        if (pending && pending.length > 0) {
          pendingPollerRef.current.fetchCampaigns();
          if (pendingPollerRef.current.activeManageTab === 'ADS') {
            pendingPollerRef.current.fetchAds();
          }
        }
      } catch (e) {}
    }, 30000);
    return () => clearInterval(checkPendingInterval);
  }, []);
  

  // 🌟 មុខងារសម្រាប់បញ្ជូនទិន្នន័យទៅ Save (Update ទៅកាន់ Facebook ពិតប្រាកដ)
  const handleSaveQuickEdit = async () => {
  if (!editCampaignName.trim()) {
    alert("⚠️ សូមបញ្ចូលឈ្មោះ Campaign!");
    return;
  }

  setIsSavingEdit(true);
  try {
    const clientToken = isFbConnected ? 'server' : '';
    
    // បាញ់ទិន្នន័យទៅកាន់ API Backend របស់អ្នក
    const res = await authFetch('/api/campaigns', {
      method: 'POST', // ឬ PUT អាស្រ័យលើ API របស់អ្នក
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        campaignId: editCampaignId,
        name: editCampaignName,
        budget: editBudget,
        startTime: editStartDate,
        stopTime: editEndDate,
        access_token: clientToken
      })
    });
    
    const data = await res.json();

    if (data.success) {
      showToast("✅ បានរក្សាទុកការកែប្រែចូល Facebook ដោយជោគជ័យ!", "success");
      setIsEditModalOpen(false);
      fetchCampaigns(); // Refresh តារាងទិន្នន័យឡើងវិញភ្លាមៗ
    } else {
      alert("❌ Facebook បដិសេធការកែប្រែ:\n\n" + (data.error || "Unknown error"));
    }
  } catch (error: any) {
    alert("❌ មានបញ្ហាតភ្ជាប់ទៅកាន់ Server API: " + error.message);
  } finally {
    setIsSavingEdit(false);
  }
};

  const [isDuplicating, setIsDuplicating] = useState(false);

  // 🌟 States សម្រាប់ Ad Set Duplicate Advanced Modal
  const [isAdSetDupeModalOpen, setIsAdSetDupeModalOpen] = useState(false);
  const [selectedAdSetForDupe, setSelectedAdSetForDupe] = useState<any>(null);
  const [adSetDupeForm, setAdSetDupeForm] = useState({
    newAdSetName: '',
    ageMin: '18',
    ageMax: '40',
    gender: 'ALL',
    targeting: '',
    adName: '',
    postUrl: '',
    callToAction: 'SEND_MESSAGE'
  });
  const [isExecutingAdSetDupe, setIsExecutingAdSetDupe] = useState(false);

  // ឧទាហរណ៍កូដកែសម្រួលនៅខាង Frontend (page.tsx) ត្រង់កន្លែងចុច Duplicate Ad
const handleOpenDuplicateModal = () => {
  // ១. ឆែកមើលថាតើបាន ടിក លើតារាង Ad ដែរឬទេ
  if (!selectedAds || selectedAds.length === 0) {
    alert("⚠️ សូមជ្រើសរើស Ad យ៉ាងហោចណាស់មួយពីក្នុងតារាង!");
    return;
  }

  // ២. ទាញយក ID របស់ Ad ទី១ ដែលបានជ្រើសរើស
  const targetAdId = selectedAds[0];
  const targetAdData = adsList.find(a => a.id === targetAdId);

  if (!targetAdData) {
    alert("❌ រកមិនឃើញទិន្នន័យ Ad នេះទេ! សូម Refresh ទំព័រម្តងទៀត។");
    return;
  }

  // ៣. បើក Modal Duplicate និងផ្ដល់តម្លៃដើមឱ្យវា
  setOriginalAdId(targetAdId);
  setDuplicateAdName(`${targetAdData.name || 'Ad'} (Duplicated)`);
  
  // បើ Ad នោះមាន Creative ស្រាប់ អាចទាញទុកជាស្រេច
  if (targetAdData.creative?.id) {
    setDuplicatePostId(targetAdData.creative.id);
  }

  setIsSingleAdDuplicateModalOpen(true);
};

  
  const executeDuplicate = async () => {
    setIsDuplicating(true);
    try {
      const pageInfo = pages.find(p => p.id === selectedPage);
      let validToken = isFbConnected ? 'server' : '';

      if (!validToken || validToken === 'null' || validToken === 'undefined') {
        alert("⚠️ រកមិនឃើញសោរ Token ទេ! សូម Connect Facebook ឡើងវិញ។");
        setIsDuplicating(false); return;
      }
      validToken = validToken.replace(/['"]+/g, '').trim();

      if (!duplicatePostId) {
        alert("⚠️ សូមជ្រើសរើស Post ថ្មីជាមុនសិន!");
        setIsDuplicating(false); return;
      }

      if (selectedCampaigns.length === 0) {
        alert("⚠️ សូមជ្រើសរើស Campaign ណាមួយជាមុនសិន!");
        setIsDuplicating(false); return;
      }

      const targetCampaignId = selectedCampaigns[0];

      // 🌟 ចំណុចសំខាន់៖ ត្រូវបញ្ជូន newPostId ទៅកាន់ API
      const res = await authFetch('/api/duplicate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          campaignId: targetCampaignId, 
          newName: duplicateAdName,
          newPostId: duplicatePostId, // 👈 ផ្ញើ Post ID ថ្មីដែលបានជ្រើសរើសទៅទីនេះ
          pageId: selectedPage,
          access_token: validToken 
        }),
      });

      const data = await res.json();
      if (data.success) {
        setIsDuplicateModalOpen(false);
        setIsSuccessModal(true);
        setActiveManageTab('ADS');
        if (typeof fetchAds === 'function') fetchAds();
      } else {
        alert("❌ ការ Duplicate បរាជ័យ:\n\n" + (data.error || "Unknown error"));
      }
    } catch (err: any) {
      alert("❌ មានបញ្ហាតភ្ជាប់ទៅកាន់ Server: " + err.message);
    } finally {
      setIsDuplicating(false);
    }
  };

  // ជំនួយការបំលែងម៉ោង Facebook ទៅដាក់ក្នុងប្រអប់ Input
  const formatForInput = (dateString?: string) => {
    if (!dateString) return "";
    try { return new Date(dateString).toISOString().slice(0, 16); } catch { return ""; }
  };

  // 🌟 មុខងារសម្រាប់ប៊ូតុង Edit តូចខាងក្រោម (Inline Edit)
  const handleInlineEdit = (id: string) => {
    setSelectedCampaigns([id]);
    const campToEdit = campaignsList.find(c => c.id === id);
    if (campToEdit) {
      setEditCampaignId(id);
      setEditCampaignName(campToEdit.name || "Campaign Selected");
      const bgt = campToEdit.daily_budget ? (Number(campToEdit.daily_budget) / 100).toString() : (campToEdit.lifetime_budget ? (Number(campToEdit.lifetime_budget) / 100).toString() : "5");
      setEditBudget(bgt);
      
      // ទាញយកថ្ងៃចាប់ផ្តើម និងថ្ងៃបញ្ចប់ពី Facebook
      setEditStartDate(campToEdit.start_time ? formatForInput(campToEdit.start_time) : new Date().toISOString().slice(0, 16));
      if (campToEdit.stop_time) {
        setEditEndDate(formatForInput(campToEdit.stop_time));
      } else {
        const d = new Date(); d.setDate(d.getDate() + 5);
        setEditEndDate(d.toISOString().slice(0, 16));
      }

      setIsEditModalOpen(true); 
    }
  };

  

  // 🌟 មុខងារពេលចុចប៊ូតុង Edit
  const handleEditCampaign = async () => {
  if (!selectedCampaigns || selectedCampaigns.length === 0) {
    alert("⚠️ សូមជ្រើសរើស Campaign យ៉ាងហោចណាស់ ១ ជាមុនសិន!");
    return;
  }

  const targetId = selectedCampaigns[0];

  if (!isFbConnected) {
    alert("⚠️ សូម Connect Facebook ជាមុនសិន!");
    return;
  }

  showToast("⏳ កំពុងទាញយកទិន្នន័យ Campaign ពី Facebook...", "info");

  try {
    // ហៅទាញយកទិន្នន័យពិតប្រាកដរបស់ Campaign នោះតាម Server Proxy
    const res = await fbGraphFetch(`${targetId}?fields=name,daily_budget,lifetime_budget,start_time,stop_time`);
    const campData = await res.json();

    if (campData.error) {
      throw new Error(campData.error.message);
    }

    // យកទិន្នន័យដែលទាញបានមកដាក់បញ្ចូលក្នុង State សម្រាប់ Edit Form
    setEditCampaignId(targetId);
    setEditCampaignName(campData.name || "");

    // បម្លែងថវិកាពី Cents មកជា Dollar ($)
    const bgt = campData.daily_budget 
      ? (Number(campData.daily_budget) / 100).toString() 
      : campData.lifetime_budget 
      ? (Number(campData.lifetime_budget) / 100).toString() 
      : "5";
    setEditBudget(bgt);

    // កំណត់កាលវិភាគ Start និង End ឱ្យត្រូវទម្រង់ Input datetime-local
    setEditStartDate(campData.start_time ? formatForInput(campData.start_time) : new Date().toISOString().slice(0, 16));
    if (campData.stop_time) {
      setEditEndDate(formatForInput(campData.stop_time));
    } else {
      const d = new Date(); 
      d.setDate(d.getDate() + 5);
      setEditEndDate(d.toISOString().slice(0, 16));
    }

    // បើកផ្ទាំង Modal Edit ឱ្យលោតឡើងមកបង្ហាញទិន្នន័យស្រាប់
    setIsEditModalOpen(true);

  } catch (err: any) {
    alert("❌ មិនអាចទាញយកទិន្នន័យ Campaign នេះបានទេ: " + err.message);
  }
};

  const getSelectedDateLabel = () => {
    const option = datePresetOptions.find(opt => opt.value === selectedDatePreset);
    return option ? option.label : "Select Date";
  };
  
  // 🌟 កែសម្រួលកូដនេះ ដើម្បីការពារកុំឱ្យអត់ស្គាល់ Page លើ Mobile
  const selectedPageData = pages.find(p => String(p.id) === String(selectedPage)) || facebookPages.find(p => String(p.id) === String(selectedPage)) || facebookPages[0];
  // ដោយសារយើងអាច Enter ID ផ្ទាល់ ពេលខ្លះ selectedPostData អាចអត់មានក្នុង posts list ទេ
  const selectedPostData = posts.find(p => p.id === selectedPost);

  // 🌟 មុខងារត្រួតពិនិត្យភាពត្រឹមត្រូវ Form (Validation Function)
  const validateForm = () => {
    if (!campaignName.trim()) {
      alert("⚠️ សូមបញ្ចូលឈ្មោះ Campaign (Campaign Name) ជាមុនសិន!");
      return false;
    }
    if (!adsetName.trim()) {
      alert("⚠️ សូមបញ្ចូលឈ្មោះ Ad Set (Ad Set Name) ជាមុនសិន!");
      return false;
    }
    if (!selectedPage) {
      alert("⚠️ សូមជ្រើសរើស Facebook Page ឱ្យបានត្រឹមត្រូវ!");
      return false;
    }
    if (!selectedPost) {
      alert("⚠️ សូមជ្រើសរើស Post ណាមួយសម្រាប់ការផ្សាយពាណិជ្ជកម្ម!");
      return false;
    }
    if (!budget || Number(budget) <= 0) {
      alert("⚠️ សូមកំណត់ថវិកា (Budget) ឱ្យបានត្រឹមត្រូវ (ត្រូវតែធំជាង 0)!");
      return false;
    }
    if (isBudgetError) {
      alert("🛑 កំហុសថវិកា៖ ថវិកាសរុបរបស់អ្នកតិចជាងចំនួនថ្ងៃដែលត្រូវរត់។");
      return false;
    }
    return true;
  };

  // 🌟 [យកវាមកដាក់ទីនេះវិញ ទើបត្រូវច្បាប់របស់ React]
  if (!isMounted) {
    return null;
  }
  
  return (
    <div className={`min-h-screen font-sans flex flex-col pb-28 md:pb-16 transition-colors duration-300 ${theme === 'dark' ? 'bg-[#0B0F17] text-slate-100' : 'bg-slate-50 text-slate-900'}`}>
      
      {/* 🌟 Ultra-Modern Cyber Floating Toast Notification (High-Contrast & Crystal Clear) */}
      {toast && (
        <div className="fixed top-5 sm:top-6 right-4 sm:right-6 z-[9999999] max-w-md w-[calc(100vw-2rem)] sm:w-auto animate-in slide-in-from-top-4 sm:slide-in-from-right-6 fade-in zoom-in-95 duration-300 pointer-events-auto">
          <div className={`relative overflow-hidden flex items-start gap-3.5 px-4 sm:px-5 py-3.5 sm:py-4 rounded-2xl sm:rounded-3xl border-2 shadow-2xl transition-all ${
            toast.type === 'success'
              ? 'bg-white dark:bg-[#0B1512] border-emerald-500 text-slate-950 dark:text-white shadow-[0_15px_45px_rgba(16,185,129,0.25)]'
              : toast.type === 'error'
              ? 'bg-white dark:bg-[#180B0F] border-rose-500 text-slate-950 dark:text-white shadow-[0_15px_45px_rgba(244,63,94,0.25)]'
              : 'bg-white dark:bg-[#0B1220] border-sky-500 text-slate-950 dark:text-white shadow-[0_15px_45px_rgba(14,165,233,0.25)]'
          }`}>
            {/* Top Accent Gradient Line */}
            <div className={`absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r ${
              toast.type === 'success' 
                ? 'from-emerald-400 via-teal-400 to-emerald-500 shadow-[0_0_8px_#10B981]' 
                : toast.type === 'error'
                ? 'from-rose-500 via-red-500 to-pink-500 shadow-[0_0_8px_#F43F5E]'
                : 'from-sky-400 via-blue-500 to-cyan-400 shadow-[0_0_8px_#0EA5E9]'
            }`}></div>

            {/* Icon with Pulse Ring */}
            <div className="relative shrink-0 mt-0.5">
              <div className={`w-9 h-9 rounded-xl flex items-center justify-center text-base font-black border ${
                toast.type === 'success' 
                  ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border-emerald-500/40' 
                  : toast.type === 'error'
                  ? 'bg-rose-500/20 text-rose-600 dark:text-rose-400 border-rose-500/40'
                  : 'bg-sky-500/20 text-sky-600 dark:text-sky-400 border-sky-500/40'
              }`}>
                {toast.type === 'success' ? '✓' : toast.type === 'error' ? '⚠️' : 'ℹ️'}
              </div>
              <span className={`absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full animate-ping ${
                toast.type === 'success' ? 'bg-emerald-400' : toast.type === 'error' ? 'bg-rose-400' : 'bg-sky-400'
              }`}></span>
            </div>

            {/* Message Content */}
            <div className="flex-1 min-w-0 pr-1">
              <div className="flex items-center gap-2 mb-0.5">
                <span className={`text-[12px] font-black uppercase tracking-wider ${
                  toast.type === 'success' ? 'text-emerald-700 dark:text-emerald-400' : toast.type === 'error' ? 'text-rose-700 dark:text-rose-400' : 'text-sky-700 dark:text-sky-400'
                }`}>
                  {toast.title || (toast.type === 'success' ? 'ជោគជ័យ (Success)' : toast.type === 'error' ? 'ការជូនដំណឹង (Notice)' : 'ដំណឹង (Info)')}
                </span>
              </div>
              <p className="text-[13px] font-bold leading-relaxed break-words whitespace-pre-line text-slate-900 dark:text-white">
                {toast.message}
              </p>
            </div>

            {/* Close Button */}
            <button 
              type="button"
              onClick={() => setToast(null)} 
              className="shrink-0 p-1 rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer text-sm leading-none font-bold"
              title="Close"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* 🌟 Global Header (Glassmorphism & Live Radar Status) */}
      {/* ========================================================= */}
      <header className={`sticky top-0 z-50 border-b px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-3 transition-all duration-300 backdrop-blur-xl ${
        theme === 'dark' 
          ? 'bg-[#0D1117]/85 border-slate-800/80 text-white shadow-[0_4px_25px_rgba(0,0,0,0.45)]' 
          : 'bg-white/80 border-slate-200/80 text-slate-900 shadow-[0_4px_20px_rgba(0,0,0,0.03)]'
      }`}>
        
        {/* ជួរទី១ សម្រាប់ Mobile (Logo និងប៊ូតុង Connect Facebook) */}
        <div className="flex items-center justify-between w-full md:w-auto gap-3">
          {/* Logo និង ទឹកប្រាក់ជំពាក់សម្រាប់ Mobile */}
          <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-2xl p-1 bg-gradient-to-br from-blue-500/15 via-indigo-500/15 to-purple-500/15 border border-indigo-500/25 shadow-sm flex items-center justify-center shrink-0 overflow-hidden backdrop-blur-md">
              <img loading="lazy" decoding="async" src="/logo.png" alt="1 Click Boost Logo" className="w-[85%] h-[85%] object-contain pointer-events-none drop-shadow-xs" />
            </div>
            <div className="flex flex-col min-w-0">
              <h1 className="text-sm sm:text-lg font-black tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 truncate drop-shadow-xs">
                Ads Manager Pro
              </h1>
              <span className="text-[9px] font-black uppercase tracking-widest text-indigo-500 dark:text-indigo-400 -mt-0.5 hidden sm:inline-block">
                1Click Boost AI
              </span>
            </div>

            {/* ទឹកប្រាក់ជំពាក់សម្រាប់ Mobile App */}
            <div className="flex lg:hidden items-center gap-1.5 px-2.5 py-1 rounded-xl border backdrop-blur-md bg-white/70 dark:bg-[#161B22]/70 border-slate-200/80 dark:border-slate-800/80 text-slate-800 dark:text-slate-200 shadow-xs shrink-0">
              <span className="text-xs">💳</span>
              <div className="flex flex-col leading-none">
                <span className="text-[11px] font-black text-red-500">${billingInfo.balance.toFixed(2)}</span>
                <span className="text-[8px] text-slate-400">Limit: ${billingInfo.threshold.toFixed(2)}</span>
              </div>
            </div>
          </div>

          {/* ផ្នែកបង្ហាញប៊ូតុង Connect Facebook និង Profile ទាំងពីរ (User & Page) នៅត្រង់ Header ទីតាំងទី១ */}
          <div className="flex items-center gap-2">
            {isFbConnected ? (
              <div className="flex items-center gap-2">
                {/* 🌟 ផ្នែកបង្ហាញរូប Profile ផ្ទាល់ខ្លួន និង Logo Page + Live Radar Neon Ring */}
                <div className="px-3.5 py-1.5 backdrop-blur-md bg-emerald-500/10 dark:bg-emerald-950/40 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 font-bold rounded-2xl flex items-center gap-2.5 text-xs shadow-xs shrink-0 transition-all duration-300">
                  
                  <div className="flex items-center -space-x-3 overflow-hidden py-0.5">
                    {/* ១. រូប Profile ផ្ទាល់ខ្លួនរបស់ User */}
                    <div className="relative inline-block" title="User Profile">
                      <img 
                        loading="lazy" decoding="async" 
                        src={userProfilePic || "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' fill='%232563eb'/%3E%3Ccircle cx='32' cy='25' r='11' fill='%23ffffff' fill-opacity='0.9'/%3E%3Cpath d='M14 56c2-11 10-17 18-17s16 6 18 17' fill='%23ffffff' fill-opacity='0.9'/%3E%3C/svg%3E"} 
                        alt="User Profile" 
                        className="w-7 h-7 rounded-full object-cover border-2 border-white dark:border-[#0D1117] shadow-xs" 
                      />
                    </div>

                    {/* ២. រូប Logo របស់ Facebook Page (ពង្រីកទំហំឱ្យធំជាងមុន w-8 h-8 ស្អាតពេញភ្នែក) */}
                    <div className="relative inline-block" title="Facebook Page Logo">
                      {selectedPageData?.picture?.data?.url ? (
                        <img 
                          loading="lazy" decoding="async" 
                          src={selectedPageData.picture.data.url} 
                          alt="Facebook Page Profile" 
                          className="w-8 h-8 rounded-full object-cover border-2 border-white dark:border-[#0D1117] shadow-sm" 
                        />
                      ) : (
                        <div className="w-8 h-8 bg-blue-600 text-white rounded-full flex items-center justify-center font-bold text-[10px] border-2 border-white dark:border-[#0D1117]">f</div>
                      )}
                      <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-500 rounded-full border-2 border-white dark:border-[#0D1117]"></span>
                    </div>
                  </div>

                  {/* 🌟 Live Neon Radar Pulse Indicator & ឈ្មោះ Page */}
                  <div className="flex items-center gap-2 pl-0.5">
                    <span className="radar-pulse-ring w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_8px_#10B981]"></span>
                    <span className="hidden sm:inline font-bold text-[13px] truncate max-w-[150px]">
                      {fbPageName || selectedPageData?.name || "Connected"}
                    </span>
                    <span className="hidden xl:inline-block px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider rounded-md bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                      LIVE
                    </span>
                  </div>
                </div>
                
                {/* ប៊ូតុង Disconnect */}
                <button 
                  onClick={async () => {
                    try {
                      localStorage.removeItem('fb_user_token');
                      localStorage.removeItem('selectedPage');
                      localStorage.removeItem('selectedAdAccount');
                      setIsFbConnected(false);
                      setFbPageName("");

                      const { data: { user } } = await supabase.auth.getUser();
                      if (user && user.email) {
                        await authFetch('/api/client/me', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ disconnect: true })
                        });
                      }

                      window.location.href = window.location.origin;
                    } catch (err) {
                      console.error("Disconnect error:", err);
                      window.location.reload();
                    }
                  }}
                  className={`px-3 py-2 font-bold rounded-xl border text-xs transition-all shadow-xs shrink-0 cursor-pointer flex items-center gap-1.5 backdrop-blur-md hover:-translate-y-0.5 active:translate-y-0 ${
                    theme === 'dark' 
                      ? 'bg-rose-950/40 border-rose-900/50 text-rose-400 hover:bg-rose-900/40' 
                      : 'bg-white/80 border-rose-200 text-rose-600 hover:bg-rose-50'
                  }`}
                  title="ចាកចេញពីការតភ្ជាប់ Facebook"
                >
                  <span>🚪</span> <span className="hidden sm:inline">Disconnect</span>
                </button>
              </div>
            ) : (
              <button 
                type="button"
                onClick={handleFacebookConnect}
                className="px-4 py-2.5 btn-futuristic btn-shimmer font-bold rounded-xl flex items-center gap-2 text-xs shrink-0 cursor-pointer"
              >
                <span className="relative z-10 flex items-center gap-1.5">
                  <span className="text-sm">🔄</span>
                  <span className="hidden sm:inline">Connect Facebook</span>
                </span>
              </button>
            )}
          </div>
        </div>

        {/* ជួរទី២ សម្រាប់ Mobile (Ad Account, Date, Lang, Theme - រៀបចំឱ្យស្អាតស្មើគ្នា) */}
        <div className="flex items-center w-full md:w-auto gap-2.5">
          
          {/* 🌟 ផ្នែកបង្ហាញទឹកប្រាក់ជំពាក់ Facebook សម្រាប់ Website / Desktop */}
          <div className={`hidden lg:flex px-3.5 h-[44px] items-center gap-2.5 rounded-xl text-[12px] font-bold border shadow-xs transition-all backdrop-blur-md ${
            theme === 'dark' ? 'bg-[#161B22]/75 border-slate-800 text-slate-200 hover:border-slate-700' : 'bg-white/75 border-slate-200 text-slate-800 hover:border-slate-300'
          }`}>
            <span className="text-base">💳</span>
            <div className="flex flex-col leading-tight">
              <div className="flex items-center gap-1">
                <span className="text-[14px] font-black text-red-500">
                  ${billingInfo.balance.toFixed(2)}
                </span>
                <span className="text-[10px] text-slate-400 font-normal">ជំពាក់</span>
              </div>
              <div className="flex items-center gap-1">
                <span className="text-[10.5px] font-bold text-slate-500 dark:text-slate-400">
                  Limit: ${billingInfo.threshold.toFixed(2)}
                </span>
              </div>
            </div>
          </div>

          {/* 🌟 ផ្នែក Badge ថ្ងៃផុតកំណត់ */}
          {clientExpiryDaysLeft !== null && (
            <div className={`hidden lg:flex px-3.5 h-[44px] items-center gap-1.5 rounded-xl text-[12px] font-bold border shadow-xs transition-colors backdrop-blur-md ${
              clientExpiryDaysLeft < 0 
                ? 'bg-red-500/10 border-red-500/30 text-red-500' 
                : clientExpiryDaysLeft <= 3 
                ? 'bg-amber-500/10 border-amber-500/30 text-amber-600 animate-pulse' 
                : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
            }`}>
              <span className="text-sm">⏳</span>
              <span className="whitespace-nowrap">
                {lang === 'kh'
                  ? clientExpiryDaysLeft < 0 
                    ? `ផុតកំណត់សេវា (${Math.abs(clientExpiryDaysLeft)} ថ្ងៃមុន)` 
                    : clientExpiryDaysLeft === 0 
                    ? 'ផុតកំណត់ថ្ងៃនេះ!' 
                    : `សេវាកម្មនៅសល់៖ ${clientExpiryDaysLeft} ថ្ងៃ`
                  : clientExpiryDaysLeft < 0
                    ? `Expired (${Math.abs(clientExpiryDaysLeft)}d ago)`
                    : clientExpiryDaysLeft === 0
                    ? 'Expires today!'
                    : `${clientExpiryDaysLeft} days left`}
              </span>
            </div>
          )}
          
          {/* Ad Account Dropdown */}
          <div className="relative flex-1 md:flex-none">
            <div 
              onClick={() => setIsAccountMenuOpen(!isAccountMenuOpen)}
              className={`border rounded-xl px-3 py-1.5 flex items-center justify-between cursor-pointer shadow-xs transition-all h-[44px] w-full md:w-[180px] lg:w-[220px] backdrop-blur-md ${
                theme === 'dark' 
                  ? 'bg-[#161B22]/75 border-slate-800 text-white hover:border-indigo-500/50 hover:bg-[#1C2128]' 
                  : 'bg-white/75 border-slate-200 text-slate-800 hover:border-indigo-400/50 hover:bg-slate-50'
              }`}
            >
              <div className="flex flex-col truncate min-w-0">
                <span className={`text-[12px] font-bold truncate leading-tight ${theme === 'dark' ? 'text-white' : 'text-slate-800'}`}>
                  {adAccountsList.find(acc => acc.account_id === selectedAdAccount)?.name || "Ad Account"}
                </span>
                <span className="text-[10px] text-slate-400 truncate">ID: {selectedAdAccount}</span>
              </div>
              <span className="text-[10px] text-slate-400 ml-1 shrink-0">▼</span>
            </div>

            {isAccountMenuOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setIsAccountMenuOpen(false)}></div>
                <div className={`absolute top-[115%] left-0 md:right-0 md:left-auto w-[280px] border rounded-xl shadow-2xl z-50 p-2 flex flex-col gap-2 ${theme === 'dark' ? 'bg-[#0D1117] border-slate-700 text-white' : 'bg-white border-slate-300'}`}>
                  <div className="text-xs font-bold text-slate-400 px-3 py-1">{adAccountsList.length} ad accounts</div>
                  <div className="max-h-[250px] overflow-y-auto custom-scrollbar">
                    {adAccountsList.map((acc: any) => (
                      <div 
                        key={acc.account_id}
                        onClick={() => {
                          const cleanId = acc.account_id.replace('act_', '');
                          setSelectedAdAccount(cleanId);
                          localStorage.setItem("selectedAdAccount", cleanId);
                          setIsAccountMenuOpen(false);
                          fetchCampaigns();
                        }}
                        className={`p-2.5 rounded-lg border flex items-center justify-between cursor-pointer transition mb-1 ${selectedAdAccount === acc.account_id ? (theme === 'dark' ? 'bg-blue-900/40 border-blue-600' : 'bg-blue-50/60 border-blue-300') : (theme === 'dark' ? 'border-slate-700 hover:bg-[#1C2128]' : 'border-slate-200 hover:bg-slate-50')}`}
                      >
                        <div className="flex items-center gap-2.5 flex-1 min-w-0 pr-2">
                          <input type="radio" checked={selectedAdAccount === acc.account_id} readOnly className="text-blue-600 w-3.5 h-3.5 shrink-0" />
                          <div className="text-left flex-1 min-w-0">
                            <div className={`text-xs font-bold truncate ${theme === 'dark' ? 'text-white' : 'text-slate-800'}`}>{acc.name}</div>
                            <div className="text-[9px] text-slate-400 truncate">ID: {acc.account_id}</div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Date Preset Dropdown */}
          <div className="relative flex-1 md:flex-none">
            <div 
              onClick={() => setIsDateMenuOpen(!isDateMenuOpen)}
              className={`border rounded-xl px-3 py-1.5 flex items-center justify-between cursor-pointer shadow-xs transition-all h-[44px] w-full md:w-[140px] select-none backdrop-blur-md ${
                theme === 'dark' 
                  ? 'bg-[#161B22]/75 border-slate-800 text-white hover:border-indigo-500/50 hover:bg-[#1C2128]' 
                  : 'bg-white/75 border-slate-200 text-slate-800 hover:border-indigo-400/50 hover:bg-slate-50'
              }`}
            >
              <div className="flex flex-col truncate min-w-0">
                 <span className="text-[9px] font-bold text-slate-400 uppercase leading-none mb-0.5">REPORTING</span>
                 <span className={`text-[12px] font-bold truncate leading-tight ${theme === 'dark' ? 'text-white' : 'text-slate-800'}`}>
                   {getSelectedDateLabel()}
                 </span>
              </div>
              <span className={`text-[10px] text-slate-400 ml-1 shrink-0 transform transition-transform duration-200 ${isDateMenuOpen ? 'rotate-180' : ''}`}>▼</span>
            </div>

            {isDateMenuOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setIsDateMenuOpen(false)}></div>
                <div className={`absolute top-[115%] right-0 w-[180px] border rounded-xl shadow-2xl z-50 p-1.5 flex flex-col animate-in fade-in slide-in-from-top-2 duration-150 ${
                  theme === 'dark' ? 'bg-[#0D1117] border-slate-700 text-white' : 'bg-white border-slate-300'
                }`}>
                  {datePresetOptions.map((option) => (
                    <div 
                      key={option.value}
                      onClick={() => {
                        setSelectedDatePreset(option.value);
                        setIsDateMenuOpen(false);
                        localStorage.setItem("selectedDatePreset", option.value);
                        
                        if (typeof fetchCampaigns === 'function') {
                          fetchCampaigns();
                        }
                      }}
                      className={`p-2 rounded-lg text-xs cursor-pointer transition flex items-center justify-between ${
                        selectedDatePreset === option.value 
                          ? 'bg-blue-600 text-white font-bold shadow-xs' 
                          : (theme === 'dark' ? 'text-slate-200 hover:bg-[#1C2128]' : 'text-slate-700 hover:bg-slate-100 font-medium')
                      }`}
                    >
                      <span>{option.label}</span>
                      {selectedDatePreset === option.value && <span className="text-xs">✓</span>}
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>

          {/* ⚡ Fast Sync Data Button (ទាញយក Post ថ្មីៗ និង Insights ក្នុង ១ វិនាទី) */}
          <button 
            type="button"
            onClick={handleQuickSyncAllData}
            disabled={isSyncingData}
            title="Sync Data ភ្លាមៗ (ទាញយក Post ថ្មី និង Insights ក្នុង ១ វិនាទី)"
            className="btn-futuristic-indigo btn-shimmer px-3 sm:px-4 h-[44px] rounded-xl text-xs font-bold cursor-pointer flex items-center justify-center gap-1.5 shadow-md shrink-0 transition-all hover:scale-105 active:scale-95 disabled:opacity-70"
          >
            <span className={`text-base inline-block ${isSyncingData ? 'animate-spin' : ''}`}>🔄</span>
            <span className="hidden sm:inline font-black">{t.syncNow}</span>
            <span className="inline sm:hidden font-black">Sync</span>
          </button>



        </div>
      </header>

      {/* 🌟 Banner ដាស់តឿន 7 ថ្ងៃមុនផុតកំណត់ (សម្រាប់ភ្ញៀវ - បិទបាន ហើយលោតម្តងទៀតរាល់ 5 ម៉ោង) */}
      {!isAdmin && !isExpiryBannerDismissed && clientExpiryDaysLeft !== null && clientExpiryDaysLeft <= 7 && (
        <div className={`w-full px-4 sm:px-6 py-2.5 border-b flex flex-col sm:flex-row items-center justify-between gap-2 text-xs sm:text-sm font-bold transition-colors ${
          clientExpiryDaysLeft <= 0
            ? 'bg-red-500/10 border-red-500/30 text-red-600 dark:text-red-400'
            : 'bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-300'
        }`}>
          <div className="flex items-center gap-2 text-center sm:text-left">
            <span className="text-base">{clientExpiryDaysLeft <= 0 ? '🚨' : '⚠️'}</span>
            <span>
              {lang === 'kh'
                ? clientExpiryDaysLeft < 0
                  ? `គណនីរបស់អ្នកបានផុតកំណត់សេវា (${Math.abs(clientExpiryDaysLeft)} ថ្ងៃមុន) ហើយ! សូមបន្តកញ្ចប់ដើម្បីប្រើប្រាស់មុខងារ Boost បន្តទៀត។`
                  : clientExpiryDaysLeft === 0
                  ? 'គណនីរបស់អ្នកនឹងផុតកំណត់នៅថ្ងៃនេះ! សូមបន្តកញ្ចប់ដើម្បីកុំឲ្យរអាក់រអួល។'
                  : `គណនីរបស់អ្នកនៅសល់ ${clientExpiryDaysLeft} ថ្ងៃទៀតផុតកំណត់ សូមបន្តកញ្ចប់ដើម្បីកុំឲ្យរអាក់រអួល។`
                : clientExpiryDaysLeft < 0
                  ? `Your subscription expired ${Math.abs(clientExpiryDaysLeft)} day(s) ago! Please renew to continue boosting.`
                  : clientExpiryDaysLeft === 0
                  ? 'Your subscription expires today! Please renew to avoid interruption.'
                  : `Your subscription expires in ${clientExpiryDaysLeft} day(s). Please renew to avoid interruption.`}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => handleTabChange('PAYMENTS')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-extrabold text-white shadow-sm transition-transform active:scale-95 cursor-pointer ${
                clientExpiryDaysLeft <= 0
                  ? 'bg-red-600 hover:bg-red-700'
                  : 'bg-amber-600 hover:bg-amber-700'
              }`}
            >
              {t.renewNow}
            </button>
            <button
              onClick={() => {
                setIsExpiryBannerDismissed(true);
                if (typeof window !== 'undefined') {
                  localStorage.setItem('expiry_banner_dismissed_at', String(Date.now()));
                }
              }}
              className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/10 transition-colors cursor-pointer"
              title="បិទសិន (លោតម្តងទៀតក្រោយ 5 ម៉ោង)"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* 🌟 Layout Main + Left Sidebar (ប៊ូតុង Logout ជាប់នឹងបាត Sidebar ឃើញជានិច្ច) */}
      <div className="flex flex-1 w-full items-stretch">

        {/* 🌟 ១. យក Object វចនានុក្រមភាសា មកដាក់ពីលើ Component Home របស់បង */}
        {/* 
          const translations = {
            kh: { createCampaign: "បង្កើតយុទ្ធនាការ", manageCampaign: "គ្រប់គ្រងយុទ្ធនាការ", aiCopywriter: "AI Copywriter", subscriptions: "គ្រប់គ្រងអតិថិជន", settings: "ការកំណត់ (Settings)", logout: "Logout ចេញពីប្រព័ន្ធ" },
            en: { createCampaign: "Create Campaign", manageCampaign: "Manage Campaigns", aiCopywriter: "AI Copywriter", subscriptions: "Manage Subscriptions", settings: "Settings", logout: "Logout" }
          };
          const t = translations[lang];
        */}

        {/* ២. យកកូដ Sidebar នេះទៅដាក់ជំនួសកន្លែងចាស់ក្នុង Page.tsx របស់បង */}
        <aside className={`hidden md:flex flex-col w-[265px] shrink-0 border-r h-[calc(100vh-64px)] sticky top-[64px] shadow-sm z-10 transition-colors backdrop-blur-xl ${
          theme === 'dark' ? 'bg-[#0D1117]/85 border-slate-800/80 text-white' : 'bg-white/85 border-slate-200/80 text-slate-800'
        }`}>
          
          {/* ១. ផ្នែកមឺនុយខាងលើ (Main Menu & Tools) */}
          <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-1.5 pt-6 custom-scrollbar">
            <div className="text-[10.5px] font-black text-slate-400 dark:text-slate-500 mb-2 px-3 uppercase tracking-widest flex items-center gap-1.5">
              <span>MAIN MENU</span>
            </div>
            
            {/* 1. Create Campaign */}
            <button 
              onClick={() => handleTabChange("CREATE")}
              className={`w-full text-left px-3.5 py-3 rounded-2xl transition-all flex items-center gap-3 cursor-pointer group relative overflow-hidden ${
                activeTab === "CREATE" 
                  ? (theme === 'dark' 
                      ? "bg-gradient-to-r from-blue-950/60 via-indigo-950/50 to-purple-950/40 border border-indigo-500/40 text-white shadow-sm" 
                      : "bg-gradient-to-r from-blue-50/90 via-indigo-50/70 to-purple-50/60 border border-indigo-200 text-indigo-950 shadow-xs") 
                  : (theme === 'dark' ? "border border-transparent text-slate-400 hover:bg-slate-800/50 hover:text-slate-100" : "border border-transparent text-slate-600 hover:bg-slate-100/80 hover:text-slate-900")
              }`}
            >
              {activeTab === "CREATE" && (
                <span className="absolute left-0 top-1/2 -translate-y-1/2 w-1.5 h-6 rounded-r-full bg-gradient-to-b from-blue-500 via-indigo-500 to-purple-600 shadow-[0_0_10px_#6366F1]"></span>
              )}
              
              <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-all duration-200 ${
                activeTab === "CREATE"
                  ? "bg-gradient-to-br from-blue-600 via-indigo-600 to-purple-600 text-white shadow-md shadow-indigo-500/25"
                  : "bg-blue-500/10 text-blue-600 dark:bg-blue-500/20 dark:text-blue-400 group-hover:scale-110"
              }`}>
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 20h9"/>
                  <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>
                </svg>
              </div>

              <span className={`text-[13.5px] truncate ${activeTab === "CREATE" ? "font-black" : "font-semibold"}`}>
                {t.createCampaign}
              </span>
            </button>

            {/* 2. Manage Campaigns */}
            <button 
              onClick={() => handleTabChange("MANAGE")}
              className={`w-full text-left px-3.5 py-3 rounded-2xl transition-all flex items-center gap-3 cursor-pointer group relative overflow-hidden ${
                activeTab === "MANAGE" 
                  ? (theme === 'dark' 
                      ? "bg-gradient-to-r from-blue-950/60 via-indigo-950/50 to-purple-950/40 border border-indigo-500/40 text-white shadow-sm" 
                      : "bg-gradient-to-r from-blue-50/90 via-indigo-50/70 to-purple-50/60 border border-indigo-200 text-indigo-950 shadow-xs") 
                  : (theme === 'dark' ? "border border-transparent text-slate-400 hover:bg-slate-800/50 hover:text-slate-100" : "border border-transparent text-slate-600 hover:bg-slate-100/80 hover:text-slate-900")
              }`}
            >
              {activeTab === "MANAGE" && (
                <span className="absolute left-0 top-1/2 -translate-y-1/2 w-1.5 h-6 rounded-r-full bg-gradient-to-b from-blue-500 via-indigo-500 to-purple-600 shadow-[0_0_10px_#6366F1]"></span>
              )}

              <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-all duration-200 ${
                activeTab === "MANAGE"
                  ? "bg-gradient-to-br from-blue-600 via-indigo-600 to-purple-600 text-white shadow-md shadow-indigo-500/25"
                  : "bg-indigo-500/10 text-indigo-600 dark:bg-indigo-500/20 dark:text-indigo-400 group-hover:scale-110"
              }`}>
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="18" y1="20" x2="18" y2="10"/>
                  <line x1="12" y1="20" x2="12" y2="4"/>
                  <line x1="6" y1="20" x2="6" y2="14"/>
                </svg>
              </div>

              <span className={`text-[13.5px] truncate ${activeTab === "MANAGE" ? "font-black" : "font-semibold"}`}>
                {t.manageCampaign}
              </span>
            </button>
            
            {/* 🌟 ផ្នែក Tools */}
            <div className={`border-t my-2.5 mt-4 ${theme === 'dark' ? 'border-slate-800' : 'border-slate-200/80'}`}></div>
            <div className="text-[10.5px] font-black text-slate-400 dark:text-slate-500 mb-2 px-3 uppercase tracking-widest flex items-center gap-1.5">
              <span>TOOLS & SUITE</span>
            </div>
            
            {/* 3. AI Copywriter */}
            <button 
              onClick={() => handleTabChange("AI")}
              className={`w-full text-left px-3.5 py-3 rounded-2xl transition-all flex items-center gap-3 cursor-pointer group relative overflow-hidden ${
                activeTab === "AI" 
                  ? (theme === 'dark' 
                      ? "bg-gradient-to-r from-purple-950/60 via-indigo-950/50 to-pink-950/40 border border-purple-500/40 text-white shadow-sm" 
                      : "bg-gradient-to-r from-purple-50/90 via-indigo-50/70 to-pink-50/60 border border-purple-200 text-purple-950 shadow-xs") 
                  : (theme === 'dark' ? "border border-transparent text-slate-400 hover:bg-slate-800/50 hover:text-slate-100" : "border border-transparent text-slate-600 hover:bg-slate-100/80 hover:text-slate-900")
              }`}
            >
              {activeTab === "AI" && (
                <span className="absolute left-0 top-1/2 -translate-y-1/2 w-1.5 h-6 rounded-r-full bg-gradient-to-b from-purple-500 via-pink-500 to-indigo-600 shadow-[0_0_10px_#A855F7]"></span>
              )}

              <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-all duration-200 ${
                activeTab === "AI"
                  ? "bg-gradient-to-br from-purple-600 via-pink-600 to-indigo-600 text-white shadow-md shadow-purple-500/25"
                  : "bg-purple-500/10 text-purple-600 dark:bg-purple-500/20 dark:text-purple-400 group-hover:scale-110"
              }`}>
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3L12 3z"/>
                </svg>
              </div>

              <span className={`text-[13.5px] truncate ${activeTab === "AI" ? "font-black" : "font-semibold"}`}>
                {t.aiCopywriter}
              </span>
            </button>

            {/* 4. Subscriptions / Admin */}
            {isAdmin && (
              <button 
                onClick={() => handleTabChange("SUBSCRIPTIONS")}
                className={`w-full text-left px-3.5 py-3 rounded-2xl transition-all flex items-center justify-between cursor-pointer group relative overflow-hidden ${
                  activeTab === "SUBSCRIPTIONS" 
                    ? (theme === 'dark' 
                        ? "bg-gradient-to-r from-emerald-950/60 via-teal-950/50 to-cyan-950/40 border border-emerald-500/40 text-white shadow-sm" 
                        : "bg-gradient-to-r from-emerald-50/90 via-teal-50/70 to-cyan-50/60 border border-emerald-200 text-emerald-950 shadow-xs") 
                    : (theme === 'dark' ? "border border-transparent text-slate-400 hover:bg-slate-800/50 hover:text-slate-100" : "border border-transparent text-slate-600 hover:bg-slate-100/80 hover:text-slate-900")
                }`}
              >
                {activeTab === "SUBSCRIPTIONS" && (
                  <span className="absolute left-0 top-1/2 -translate-y-1/2 w-1.5 h-6 rounded-r-full bg-gradient-to-b from-emerald-500 via-teal-500 to-cyan-600 shadow-[0_0_10px_#10B981]"></span>
                )}

                <div className="flex items-center gap-3 relative">
                  <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-all duration-200 ${
                    activeTab === "SUBSCRIPTIONS"
                      ? "bg-gradient-to-br from-emerald-600 via-teal-600 to-cyan-600 text-white shadow-md shadow-emerald-500/25"
                      : "bg-emerald-500/10 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-400 group-hover:scale-110"
                  }`}>
                    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
                      <circle cx="9" cy="7" r="4"/>
                      <path d="M23 21v-2a4 4 0 0 0-3-3.87"/>
                      <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
                    </svg>
                  </div>
                  <span className={`text-[13.5px] truncate ${activeTab === "SUBSCRIPTIONS" ? "font-black" : "font-semibold"}`}>
                    {lang === 'kh' ? 'គ្រប់គ្រងអតិថិជន' : 'Manage Clients'}
                  </span>
                </div>

                {pendingSlipsCount > 0 ? (
                  <span className="px-2 py-0.5 bg-red-600 text-white font-black text-[11px] rounded-full shadow-md flex items-center justify-center animate-bounce">
                    {pendingSlipsCount} ថ្មី
                  </span>
                ) : (
                  <span className="text-xs opacity-40">0</span>
                )}
              </button>
            )}

            {/* 6. Telegram Bot */}
            <button 
              onClick={() => handleTabChange("TELEGRAM")}
              className={`w-full text-left px-3.5 py-3 rounded-2xl transition-all flex items-center gap-3 cursor-pointer group relative overflow-hidden ${
                activeTab === "TELEGRAM" 
                  ? (theme === 'dark' 
                      ? "bg-gradient-to-r from-sky-950/60 via-blue-950/50 to-indigo-950/40 border border-sky-500/40 text-white shadow-sm" 
                      : "bg-gradient-to-r from-sky-50/90 via-blue-50/70 to-indigo-50/60 border border-sky-200 text-sky-950 shadow-xs") 
                  : (theme === 'dark' ? "border border-transparent text-slate-400 hover:bg-slate-800/50 hover:text-slate-100" : "border border-transparent text-slate-600 hover:bg-slate-100/80 hover:text-slate-900")
              }`}
            >
              {activeTab === "TELEGRAM" && (
                <span className="absolute left-0 top-1/2 -translate-y-1/2 w-1.5 h-6 rounded-r-full bg-gradient-to-b from-sky-400 via-blue-500 to-indigo-600 shadow-[0_0_10px_#0EA5E9]"></span>
              )}

              <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-all duration-200 ${
                activeTab === "TELEGRAM"
                  ? "bg-gradient-to-br from-sky-500 via-blue-600 to-indigo-600 text-white shadow-md shadow-sky-500/25"
                  : "bg-cyan-500/10 text-cyan-600 dark:bg-cyan-500/20 dark:text-cyan-400 group-hover:scale-110"
              }`}>
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m22 2-7 20-4-9-9-4Z"/>
                  <path d="M22 2 11 13"/>
                </svg>
              </div>

              <span className={`text-[13.5px] truncate ${activeTab === "TELEGRAM" ? "font-black" : "font-semibold"}`}>
                {t.telegramBot}
              </span>
            </button>

            {/* 7. Smart Ad Rules (ច្បាប់បិទ Ad ស្វ័យប្រវត្តិកុំឱ្យខាតលុយ) */}
            <button 
              onClick={() => setIsSmartRulesModalOpen(true)}
              className={`w-full text-left px-3.5 py-3 rounded-2xl transition-all flex items-center justify-between cursor-pointer group relative overflow-hidden border border-indigo-500/30 ${
                theme === 'dark' 
                  ? "bg-gradient-to-r from-indigo-950/40 via-purple-950/30 to-pink-950/20 text-indigo-300 hover:border-indigo-400 hover:text-white" 
                  : "bg-gradient-to-r from-indigo-50/80 via-purple-50/60 to-pink-50/50 text-indigo-950 hover:bg-indigo-100/80"
              }`}
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 bg-gradient-to-br from-indigo-500 via-purple-500 to-pink-500 text-white shadow-md shadow-indigo-500/25 group-hover:scale-110 transition-transform">
                  🎯
                </div>
                <div className="flex flex-col truncate">
                  <span className="text-[13.5px] font-black truncate">
                    Smart Ad Rules
                  </span>
                  <span className="text-[9.5px] text-emerald-500 font-bold flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                    {t.smartRulesDesc}
                  </span>
                </div>
              </div>
              <span className="px-1.5 py-0.5 rounded-full font-black text-[9px] uppercase tracking-wider bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                ACTIVE
              </span>
            </button>

         </div>

         {/* ២. ផ្នែកបាតក្រោម៖ បង្ហាញ Gmail គណនី, ប៊ូតុង Setting (មាន Dropdown) និង Logout */}
         <div className={`p-4 border-t shrink-0 flex flex-col gap-2 ${theme === 'dark' ? 'border-slate-800 bg-[#0D1117]/60' : 'border-slate-200/80 bg-white/60'}`}>
            {loggedInEmail && (
              <div
                className={`flex items-center gap-2.5 px-3 py-2 rounded-2xl border ${
                  theme === 'dark'
                    ? 'bg-slate-900/70 border-slate-800 text-slate-200'
                    : 'bg-slate-50 border-slate-200/80 text-slate-700'
                }`}
                title={loggedInEmail}
              >
                <div className="w-7 h-7 rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 text-white font-black text-xs flex items-center justify-center shrink-0 uppercase shadow-xs">
                  {loggedInEmail.charAt(0)}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 leading-none mb-0.5">
                    {isAdmin ? 'Admin Account' : 'Account'}
                  </div>
                  <div className="text-[11.5px] font-bold truncate leading-tight">
                    {loggedInEmail}
                  </div>
                </div>
              </div>
            )}

            {/* 🌟 ប៊ូតុង Settings មេ និងកូន Tab */}
            <div>
              <button
                onClick={() => setShowSettingSubTabs(!showSettingSubTabs)}
                className={`w-full flex items-center justify-between px-3.5 py-3 rounded-2xl transition-all cursor-pointer group relative overflow-hidden ${
                  activeTab === "PAYMENTS" || activeTab === "SETTINGS"
                    ? (theme === 'dark' 
                        ? "bg-gradient-to-r from-blue-950/60 via-indigo-950/50 to-purple-950/40 border border-indigo-500/40 text-white shadow-sm" 
                        : "bg-gradient-to-r from-blue-50/90 via-indigo-50/70 to-purple-50/60 border border-indigo-200 text-indigo-950 shadow-xs")
                    : (theme === 'dark' ? "border border-transparent text-slate-400 hover:bg-slate-800/50 hover:text-slate-100" : "border border-transparent text-slate-600 hover:bg-slate-100/80 hover:text-slate-900")
                }`}
              >
                {(activeTab === "PAYMENTS" || activeTab === "SETTINGS") && (
                  <span className="absolute left-0 top-1/2 -translate-y-1/2 w-1.5 h-6 rounded-r-full bg-gradient-to-b from-blue-500 via-indigo-500 to-purple-600 shadow-[0_0_10px_#6366F1]"></span>
                )}

                <div className="flex items-center gap-3">
                  <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-all duration-200 ${
                    activeTab === "PAYMENTS" || activeTab === "SETTINGS"
                      ? "bg-gradient-to-br from-blue-600 via-indigo-600 to-purple-600 text-white shadow-md shadow-indigo-500/25"
                      : "bg-slate-500/10 text-slate-600 dark:bg-slate-500/20 dark:text-slate-400 group-hover:scale-110"
                  }`}>
                    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="12" cy="12" r="3"/>
                      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/>
                    </svg>
                  </div>
                  <span className={`text-[13.5px] truncate ${activeTab === "PAYMENTS" || activeTab === "SETTINGS" ? "font-black" : "font-semibold"}`}>
                    {t.settings}
                  </span>
                </div>
                <span className={`text-xs transform transition-transform duration-200 text-slate-400 ${showSettingSubTabs ? 'rotate-180' : ''}`}>
                  ▼
                </span>
              </button>

              {/* កូន Tab ទាំងបីដែលនឹងទម្លាក់ចុះមកក្រោម */}
              {showSettingSubTabs && (
                <div className="flex flex-col gap-1 mt-2 pl-4 border-l-2 border-slate-200 dark:border-slate-800 ml-4 animate-in fade-in slide-in-from-top-2 duration-200">
                  
                  {/* ទី១៖ ការទូទាត់ Payment */}
                  <button
                    onClick={() => handleTabChange("PAYMENTS")}
                    className={`w-full text-left px-3 py-2.5 rounded-xl text-[13px] font-bold transition-all cursor-pointer flex items-center gap-2.5 ${
                      activeTab === "PAYMENTS"
                        ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-300 font-black shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <svg className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <rect x="2" y="5" width="20" height="14" rx="2"/>
                      <line x1="2" y1="10" x2="22" y2="10"/>
                    </svg>
                    <span>{t.payments}</span>
                  </button>

                  {/* ទី២៖ ភ្ជាប់ Telegram */}
                  <button
                    onClick={() => handleTabChange("TELEGRAM")}
                    className={`w-full text-left px-3 py-2.5 rounded-xl text-[13px] font-bold transition-all cursor-pointer flex items-center gap-2.5 ${
                      activeTab === "TELEGRAM"
                        ? 'bg-sky-100 text-sky-700 dark:bg-sky-900/50 dark:text-sky-300 font-black shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <svg className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="m22 2-7 20-4-9-9-4Z"/>
                      <path d="M22 2 11 13"/>
                    </svg>
                    <span>{t.telegramBot}</span>
                  </button>

                  {/* ទី៣៖ Change Password */}
                  <button
                    onClick={() => handleTabChange("SETTINGS")}
                    className={`w-full text-left px-3 py-2.5 rounded-xl text-[13px] font-bold transition-all cursor-pointer flex items-center gap-2.5 ${
                      activeTab === "SETTINGS"
                        ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-300 font-black shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <svg className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
                      <path d="m9 12 2 2 4-4"/>
                    </svg>
                    <span>{t.changePassword}</span>
                  </button>
                  
                </div>
              )}
            </div>

            {/* ប៊ូតុង Logout */}
            <button 
              type="button"
              onClick={handleLogout}
              className={`w-full px-4 py-3 font-bold rounded-2xl border text-xs transition-all shadow-xs flex items-center justify-center gap-2 cursor-pointer mt-1 hover:-translate-y-0.5 active:translate-y-0 ${
                theme === 'dark' 
                  ? 'bg-rose-950/40 border-rose-900/50 text-rose-400 hover:bg-rose-900/40' 
                  : 'bg-white border-rose-200 text-rose-600 hover:bg-rose-50'
              }`}
              title="ចាកចេញពីគណនី / Logout"
            >
              <svg className="w-4 h-4 text-rose-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>
                <polyline points="16 17 21 12 16 7"/>
                <line x1="21" y1="12" x2="9" y2="12"/>
              </svg>
              <span className="text-[13.5px]">{t.logout}</span>
            </button>

         </div>

        </aside>

        {/* Main Content Area */}
        <main className="flex-1 w-full min-w-0 p-4 lg:p-8 relative">
          {isViewOnlyLocked && activeTab !== "PAYMENTS" && (
            <div className="max-w-[1400px] mx-auto w-full mb-4 p-4 rounded-2xl border border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-200 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-sm">
              <div className="flex items-center gap-2.5 text-xs sm:text-sm font-bold">
                <span className="text-lg">🔒</span>
                <span>
                  {lang === 'kh'
                    ? isPendingClient
                      ? 'គណនីរបស់អ្នកកំពុងរង់ចាំការបើកដំណើរការ (View-Only Mode) — អ្នកអាចមើលផ្ទាំងប្រព័ន្ធបាន ប៉ុន្តែមិនទាន់អាចចុចប្រើមុខងារផ្សេងៗបានទេ។ សូមបង់ប្រាក់ដើម្បីបើកដំណើរការ!'
                      : 'គណនីរបស់អ្នកបានផុតកំណត់សេវា (View-Only Mode) — សូមបង់ប្រាក់បន្តកញ្ចប់ដើម្បីប្រើប្រាស់មុខងារទាំងអស់ឡើងវិញ!'
                    : isPendingClient
                      ? 'Your account is pending activation (View-Only Mode). You can preview the dashboard, but actions are locked until payment is completed.'
                      : 'Your subscription has expired (View-Only Mode). Please renew your plan to unlock all features.'}
                </span>
              </div>
              <button
                type="button"
                data-allow-expired="true"
                onClick={() => handleTabChange('PAYMENTS')}
                className="shrink-0 px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-xs font-extrabold shadow-md transition cursor-pointer"
              >
                {lang === 'kh' ? '💳 ទៅកាន់កន្លែងបង់ប្រាក់' : '💳 Go to Payments'}
              </button>
            </div>
          )}

          <div
            className="max-w-[1400px] mx-auto w-full"
            onClickCapture={(e) => {
              if (!isViewOnlyLocked || activeTab === "PAYMENTS") return;
              if ((e.target as HTMLElement)?.closest('[data-allow-expired="true"]')) return;
              e.preventDefault();
              e.stopPropagation();
              showToast(
                lang === 'kh'
                  ? "🔒 គណនីស្ថិតក្នុង View-Only Mode! សូមចូលទៅកាន់ផ្នែកបង់ប្រាក់ដើម្បីបើកដំណើរការ។"
                  : "🔒 View-Only Mode! Please complete payment in the Payments tab to unlock.",
                "error"
              );
            }}
            onSubmitCapture={(e) => {
              if (!isViewOnlyLocked || activeTab === "PAYMENTS") return;
              e.preventDefault();
              e.stopPropagation();
              showToast(
                lang === 'kh'
                  ? "🔒 គណនីស្ថិតក្នុង View-Only Mode! សូមចូលទៅកាន់ផ្នែកបង់ប្រាក់ដើម្បីបើកដំណើរការ។"
                  : "🔒 View-Only Mode! Please complete payment in the Payments tab to unlock.",
                "error"
              );
            }}
            onChangeCapture={(e) => {
              if (!isViewOnlyLocked || activeTab === "PAYMENTS") return;
              e.preventDefault();
              e.stopPropagation();
            }}
          >
            
            {/* ========================================================= */}
            {/* ផ្ទាំងជំនួយការ AI Copywriter (Gemini Clone UI 100%) */}
            {/* ========================================================= */}
            {activeTab === "AI" && (
              <AICopywriterTab
                lang={lang}
                theme={theme}
                aiResults={aiResults}
                aiLoading={aiLoading}
                aiInput={aiInput}
                setAiInput={setAiInput}
                aiMedia={aiMedia}
                aiMediaPreview={aiMediaPreview}
                handleAiMediaChange={handleAiMediaChange}
                removeAiMedia={removeAiMedia}
                generateAiCopy={generateAiCopy}
                resetAiChat={resetAiChat}
                showToast={showToast}
              />
            )}

            {/* ========================================================= */}
            {/* 🌟 មជ្ឈមណ្ឌលជំនួយ & វីដេអូបង្រៀន (Help Center) */}
            {/* ========================================================= */}
            {activeTab === "HELP" && (
              <HelpCenterTab theme={theme} />
            )}

            {/* ========================================================= */}
            {/* 🌟 ផ្ទាំងភ្ជាប់ Telegram Bot ទទួលការជូនដំណឹង (Telegram Tab) */}
            {/* ========================================================= */}
            {activeTab === "TELEGRAM" && (
              <TelegramTab theme={theme} showToast={showToast} lang={lang} />
            )}

            {/* ពេលចុចលើ tab ការទូទាត់ payment */}
            {activeTab === "PAYMENT" && (
              <div className="p-6 rounded-2xl shadow-sm border w-full max-w-xl mx-auto my-6 bg-white dark:bg-[#0D1117] border-slate-200 dark:border-slate-700">
                <h2 className="text-lg font-bold mb-4">💳 ព័ត៌មានការទូទាត់ (Payment)</h2>
                <p className="text-sm text-slate-500">កន្លែងសម្រាប់គ្រប់គ្រងប្រព័ន្ធទូទាត់ប្រាក់...</p>
                {/* ដាក់កូដ Payment របស់អ្នកនៅទីនេះ */}
              </div>
            )}

            {/* ពេលចុចលើ tab Change Password */}
            {/* ========================================================= */}
            {/* 🌟 ផ្ទាំងប្ដូរលេខសម្ងាត់ (Change Password) មានរូបភ្នែកមើល Password */}
            {/* ========================================================= */}
            {(activeTab === "SETTINGS" || activeTab === "CHANGE_PASSWORD") && (
              <SettingsTab 
                theme={theme} 
                setTheme={setTheme} 
                lang={lang} 
                setLang={setLang} 
                showToast={showToast} 
              />
            )}

            {/* ========================================================= */}
            {/* ផ្ទាំងគ្រប់គ្រងអតិថិជន (CRM & SUBSCRIPTIONS) */}
            {/* ========================================================= */}
            {activeTab === "SUBSCRIPTIONS" && (
              <div className={`p-4 sm:p-6 lg:p-8 rounded-3xl shadow-2xl border w-full max-w-7xl mx-auto my-6 animate-in fade-in duration-300 transition-all backdrop-blur-xl relative ${
                theme === 'dark' 
                  ? 'bg-[#0B0F17]/95 border-slate-800 text-slate-100 shadow-[0_20px_60px_rgba(0,0,0,0.6)]' 
                  : 'bg-white/95 border-slate-200 text-slate-900 shadow-[0_20px_50px_rgba(0,0,0,0.06)]'
              }`}>
                
                {/* 🌟 ផ្ទាំង Alert ពណ៌ទឹកក្រូចអណ្តែតនៅខាងស្តាំលើ (Floating Top-Right) */}
                {isAdmin && pendingSlipsCount > 0 && (
                  <div className="fixed top-20 right-6 z-[999999] animate-in slide-in-from-top-5 fade-in duration-300">
                    <div 
                      onClick={() => {
                        setActiveTab("SUBSCRIPTIONS");
                        setClientStatusFilter('pending_slip');
                        const firstPending = clients.find(c => c.slip_status === 'pending');
                        if (firstPending) {
                          setHighlightedClientId(firstPending.id);
                          setTimeout(() => {
                            const el = clientRowRefs.current[firstPending.id];
                            if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                          }, 200);
                        }
                      }}
                      className="flex items-center gap-3 px-5 py-3.5 bg-gradient-to-r from-amber-500 via-orange-500 to-rose-600 hover:from-amber-600 hover:to-rose-700 text-white font-bold rounded-2xl shadow-[0_10px_35px_rgba(249,115,22,0.45)] border border-orange-300/40 backdrop-blur-md cursor-pointer transition-transform hover:scale-105 active:scale-95"
                      title="ចុចដើម្បីពិនិត្យ Slip ថ្មីដែលរង់ចាំការ Approve"
                    >
                      <div className="w-9 h-9 rounded-full bg-white/20 flex items-center justify-center text-lg shrink-0 shadow-inner">
                        🔔
                      </div>
                      <div className="flex flex-col text-left">
                        <span className="text-[13.5px] font-black tracking-wide">មាន Slip ថ្មីរង់ចាំ Approve!</span>
                        <span className="text-[11px] opacity-95 font-medium">ចំនួន {pendingSlipsCount} ភ័ស្តុតាងទូទាត់ប្រាក់</span>
                      </div>
                      <span className="w-7 h-7 bg-white text-orange-600 rounded-full font-black text-xs flex items-center justify-center shadow-md ml-2 animate-bounce">
                        {pendingSlipsCount}
                      </span>
                    </div>
                  </div>
                )}

                {/* 🏦 តារាងមើលលុយចូលកុង (Bank Transactions: Unmatched vs Matched) */}
                {isAdmin && <BankTransactionsPanel theme={theme} lang={lang} />}

                {/* Header Section (Glassmorphism & Action Buttons) */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-7 pb-6 border-b border-slate-200 dark:border-slate-800">
                  <div className="flex items-center gap-3.5">
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-600 via-indigo-600 to-purple-600 p-0.5 shadow-lg flex items-center justify-center text-2xl shrink-0 text-white shadow-indigo-500/25">
                      👥
                    </div>
                    <div>
                      <h1 className={`text-xl sm:text-2xl font-black tracking-tight flex items-center gap-2 ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>
                        {lang === 'kh' ? 'មជ្ឈមណ្ឌលគ្រប់គ្រងអតិថិជន (Client CRM Hub)' : 'Client CRM Hub'}
                      </h1>
                      <p className={`text-xs sm:text-sm mt-0.5 ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>
                        {lang === 'kh'
                          ? 'គ្រប់គ្រងគណនី, តាមដានសុពលភាព, ពិនិត្យ Slip បង់ប្រាក់ និងភ្ជាប់ Facebook Page ស្វ័យប្រវត្តិ'
                          : 'Manage accounts, track subscriptions, verify payment slips & auto-link Facebook Pages'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 sm:gap-2.5 flex-wrap">
                    {/* 🔄 Refresh Button */}
                    <button 
                      type="button"
                      onClick={() => {
                        fetchClients();
                        showToast("🔄 កំពុងទាញយកទិន្នន័យអតិថិជនថ្មី...", "info");
                      }} 
                      className={`p-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                        theme === 'dark' ? 'bg-[#161B22] border-slate-700 text-slate-300 hover:bg-slate-800' : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'
                      }`}
                      title="Refresh Client Data"
                    >
                      <span className={loadingClients ? 'animate-spin' : ''}>🔄</span>
                      <span className="hidden sm:inline">Refresh</span>
                    </button>

                    {/* 📊 Export to CSV / Excel Button */}
                    <button 
                      type="button"
                      onClick={handleExportClientsToCSV}
                      className="px-3.5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs transition-all shadow-md cursor-pointer flex items-center gap-1.5"
                      title="ទាញយកទិន្នន័យអតិថិជនជា File Excel / CSV"
                    >
                      <span>📥</span> <span>Export Excel</span>
                    </button>

                    {/* ➕ Create Client Button */}
                    <button 
                      type="button"
                      onClick={() => setShowSubModal(true)} 
                      className="btn-futuristic px-4 py-2.5 text-white font-bold rounded-xl text-xs transition-all shadow-lg cursor-pointer flex items-center gap-1.5"
                    >
                      <span className="text-sm font-black">+</span> <span>{lang === 'kh' ? 'បង្កើតគណនីថ្មី' : 'Create Account'}</span>
                    </button>
                  </div>
                </div>

                {/* 🌟 Futuristic Bento Metric KPI Cards ទាំង ៥ */}
                {(() => {
                  const totalClients = clients.length;
                  const activeClients = clients.filter(c => new Date(c.expiry_date) >= new Date()).length;
                  const activePct = totalClients > 0 ? Math.round((activeClients / totalClients) * 100) : 0;
                  const expiringSoon = clients.filter(c => {
                    const today = new Date();
                    const expiry = new Date(c.expiry_date);
                    const diffDays = Math.ceil((expiry.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
                    return diffDays >= 0 && diffDays <= 7;
                  }).length;
                  const expiredClients = clients.filter(c => new Date(c.expiry_date) < new Date()).length;
                  const now = new Date();
                  let totalRevenue = 0;
                  let todayRevenue = 0;
                  let monthRevenue = 0;

                  clients.forEach(c => {
                    const history = Array.isArray(c.payment_history) ? c.payment_history : [];
                    if (history.length > 0) {
                      history.forEach((h: any) => {
                        if (h?.status === 'approved') {
                          const amt = Number(h.amount) || 0;
                          totalRevenue += amt;
                          const d = new Date(h.verified_at || h.date || '');
                          if (!isNaN(d.getTime())) {
                            if (d.toDateString() === now.toDateString()) todayRevenue += amt;
                            if (d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear()) monthRevenue += amt;
                          }
                        }
                      });
                    } else if (c.slip_status === 'approved') {
                      const amt = Number(c.amount) || 0;
                      totalRevenue += amt;
                      const d = new Date(c.start_date || c.created_at || '');
                      if (!isNaN(d.getTime())) {
                        if (d.toDateString() === now.toDateString()) todayRevenue += amt;
                        if (d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear()) monthRevenue += amt;
                      }
                    }
                  });
                  const displayRevenue = Number(localStorage.getItem("admin_custom_revenue") || totalRevenue);
                  const pendingSlips = clients.filter(c => c.slip_status === 'pending').length || 0;

                  return (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5 sm:gap-4 mb-7">
                      
                      {/* 1. សរុបអតិថិជន (TOTAL CLIENTS) */}
                      <div className={`p-4 sm:p-5 rounded-2xl border shadow-sm flex flex-col justify-between transition-all hover:translate-y-[-2px] ${theme === 'dark' ? 'bg-[#0E1420]/80 border-slate-800' : 'bg-slate-50 border-slate-200'}`}>
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                            {lang === 'kh' ? 'សរុបអតិថិជន' : 'Total Clients'}
                          </span>
                          <span className="w-8 h-8 rounded-xl bg-blue-500/10 text-blue-500 flex items-center justify-center text-sm font-bold">👥</span>
                        </div>
                        <div>
                          <div className={`text-2xl sm:text-3xl font-black ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>{totalClients}</div>
                          <span className="text-[11px] text-slate-400 font-medium">
                            {lang === 'kh' ? 'គណនីក្នុងប្រព័ន្ធទាំងមូល' : 'All registered accounts'}
                          </span>
                        </div>
                      </div>

                      {/* 2. អតិថិជនសកម្ម (ACTIVE SUBSCRIPTIONS) */}
                      <div className={`p-4 sm:p-5 rounded-2xl border shadow-sm flex flex-col justify-between transition-all hover:translate-y-[-2px] ${theme === 'dark' ? 'bg-[#0E1420]/80 border-slate-800' : 'bg-slate-50 border-slate-200'}`}>
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-[11px] font-black uppercase tracking-wider text-emerald-500">
                            {lang === 'kh' ? 'កំពុងដំណើរការ' : 'Active'}
                          </span>
                          <span className="w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center text-sm font-bold">✓</span>
                        </div>
                        <div>
                          <div className="text-2xl sm:text-3xl font-black text-emerald-500">{activeClients}</div>
                          <div className="flex items-center gap-1.5 mt-1">
                            <div className="flex-1 bg-slate-200 dark:bg-slate-700 h-1.5 rounded-full overflow-hidden">
                              <div className="bg-emerald-500 h-full rounded-full transition-all duration-500" style={{ width: `${activePct}%` }}></div>
                            </div>
                            <span className="text-[10.5px] font-bold text-emerald-500">{activePct}%</span>
                          </div>
                        </div>
                      </div>

                      {/* 3. ជិតផុតកំណត់ & ផុតកំណត់ (EXPIRING / EXPIRED) */}
                      <div className={`p-4 sm:p-5 rounded-2xl border shadow-sm flex flex-col justify-between transition-all hover:translate-y-[-2px] ${theme === 'dark' ? 'bg-[#0E1420]/80 border-slate-800' : 'bg-slate-50 border-slate-200'}`}>
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-[11px] font-black uppercase tracking-wider text-amber-500">
                            {lang === 'kh' ? 'ជិត & ផុតកំណត់' : 'Expiring & Expired'}
                          </span>
                          <span className="w-8 h-8 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center text-sm font-bold">⏳</span>
                        </div>
                        <div>
                          <div className="flex items-baseline gap-2">
                            <span className="text-2xl sm:text-3xl font-black text-amber-500">{expiringSoon}</span>
                            <span className="text-xs text-rose-500 font-bold">/ {expiredClients} {lang === 'kh' ? 'ផុត' : 'expired'}</span>
                          </div>
                          <span className="text-[11px] text-slate-400 font-medium">
                            {lang === 'kh' ? 'សល់ ≤ ៧ ថ្ងៃ / ផុតកំណត់' : '≤ 7 days left / Expired'}
                          </span>
                        </div>
                      </div>

                      {/* 4. ប្រាក់ចំណូលសរុប (TOTAL REVENUE) — ចុចដើម្បីមើលប្រវត្តិ Full Option */}
                      <div
                        onClick={() => setIsRevenueHistoryOpen(true)}
                        className={`p-4 sm:p-5 rounded-2xl border shadow-sm flex flex-col justify-between transition-all hover:translate-y-[-2px] hover:border-amber-500/60 cursor-pointer relative group ${theme === 'dark' ? 'bg-[#0E1420]/80 border-slate-800' : 'bg-slate-50 border-slate-200'}`}
                      >
                        <div className="flex items-center justify-between gap-1 mb-2">
                          <span className="text-[11px] font-black uppercase tracking-wider text-amber-400">
                            {lang === 'kh' ? 'ចំណូលសរុប' : 'Total Revenue'}
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setIsRevenueHistoryOpen(true);
                              }}
                              className="text-[10px] bg-amber-500 hover:bg-amber-600 text-white px-2 py-0.5 rounded-full font-bold transition shadow-xs cursor-pointer flex items-center gap-0.5"
                              title={lang === 'kh' ? 'មើលប្រវត្តិចំណូលលម្អិត (Full Option)' : 'View Revenue History'}
                            >
                              <span>📊</span> {lang === 'kh' ? 'ប្រវត្តិ' : 'History'}
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                const currentVal = localStorage.getItem("admin_custom_revenue") || totalRevenue.toString();
                                setCustomRevenueInput(currentVal);
                                setIsRevenueModalOpen(true);
                              }}
                              className="text-[10px] bg-gradient-to-r from-blue-500 to-indigo-600 hover:from-blue-600 hover:to-indigo-700 text-white px-2 py-0.5 rounded-full font-bold transition shadow-xs cursor-pointer flex items-center gap-1"
                              title={lang === 'kh' ? 'កែប្រែប្រាក់ចំណូលសរុប' : 'Edit Total Revenue'}
                            >
                              <span>✏️</span> {lang === 'kh' ? 'កែ' : 'Edit'}
                            </button>
                          </div>
                        </div>
                        <div>
                          <div className="text-2xl sm:text-3xl font-black text-amber-400 font-mono">
                            ${displayRevenue.toFixed(2)}
                          </div>
                          <div className="text-[11px] text-slate-400 font-medium mt-0.5 flex items-center gap-1.5 flex-wrap">
                            <span>{lang === 'kh' ? 'ថ្ងៃនេះ:' : 'Today:'} <strong className="text-emerald-400">${todayRevenue.toFixed(2)}</strong></span>
                            <span>•</span>
                            <span>{lang === 'kh' ? 'ខែនេះ:' : 'This Month:'} <strong className="text-amber-300">${monthRevenue.toFixed(2)}</strong></span>
                          </div>
                        </div>
                      </div>

                      {/* 5. រង់ចាំពិនិត្យ SLIP (PENDING SLIPS) */}
                      <div 
                        onClick={() => pendingSlips > 0 && setClientStatusFilter('pending_slip')}
                        className={`p-4 sm:p-5 rounded-2xl border shadow-sm flex flex-col justify-between transition-all hover:translate-y-[-2px] cursor-pointer ${
                          pendingSlips > 0 
                            ? 'bg-gradient-to-br from-rose-500/15 via-orange-500/10 to-amber-500/15 border-rose-500/40 animate-pulse' 
                            : (theme === 'dark' ? 'bg-[#0E1420]/80 border-slate-800' : 'bg-slate-50 border-slate-200')
                        }`}
                      >
                        <div className="flex items-center justify-between mb-2">
                          <span className={`text-[11px] font-black uppercase tracking-wider ${pendingSlips > 0 ? 'text-rose-500' : 'text-slate-400'}`}>
                            {lang === 'kh' ? 'រង់ចាំពិនិត្យ SLIP' : 'Pending Slips'}
                          </span>
                          <span className={`w-8 h-8 rounded-xl flex items-center justify-center text-sm font-bold ${pendingSlips > 0 ? 'bg-rose-500 text-white shadow-md' : 'bg-slate-200 dark:bg-slate-800 text-slate-400'}`}>
                            🧾
                          </span>
                        </div>
                        <div>
                          <div className={`text-2xl sm:text-3xl font-black ${pendingSlips > 0 ? 'text-rose-500' : (theme === 'dark' ? 'text-slate-500' : 'text-slate-400')}`}>
                            {pendingSlips}
                          </div>
                          <span className={`text-[11px] font-medium ${pendingSlips > 0 ? 'text-rose-400 font-bold' : 'text-slate-400'}`}>
                            {pendingSlips > 0 ? (lang === 'kh' ? 'ចុចទីនេះដើម្បីពិនិត្យ ↗' : 'Click to review ↗') : (lang === 'kh' ? 'គ្មាន Slip រង់ចាំ ✓' : 'No pending slips ✓')}
                          </span>
                        </div>
                      </div>

                    </div>
                  );
                })()}

                {/* 🌟 ផ្ទាំង Search & Filters ស្វែងរកអតិថិជនកម្រិតខ្ពស់ */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-5">
                  {/* ប្រអប់ Search */}
                  <div className="relative flex-1 max-w-lg">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-sm">🔍</span>
                    <input
                      type="text"
                      value={clientSearchQuery}
                      onChange={(e) => setClientSearchQuery(e.target.value)}
                      placeholder={lang === 'kh' ? 'ស្វែងរកតាមឈ្មោះ, អ៊ីមែល, លេខទូរស័ព្ទ, ឬ Facebook Page...' : 'Search by name, email, phone, or Facebook Page...'}
                      className={`w-full pl-10 pr-9 py-2.5 rounded-2xl border text-xs sm:text-sm outline-none transition-all ${
                        theme === 'dark' 
                          ? 'bg-[#0E1420] border-slate-700 text-white placeholder-slate-500 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20' 
                          : 'bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20'
                      }`}
                    />
                    {clientSearchQuery && (
                      <button
                        onClick={() => setClientSearchQuery("")}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-white text-xs font-bold w-5 h-5 rounded-full flex items-center justify-center cursor-pointer"
                        title="សម្អាត"
                      >
                        ✕
                      </button>
                    )}
                  </div>

                  {/* Filter Badges with Live Counts */}
                  <div className="flex items-center gap-1.5 overflow-x-auto custom-scrollbar pb-1 md:pb-0 flex-nowrap text-xs">
                    {[
                      { key: 'all', label: lang === 'kh' ? 'ទាំងអស់' : 'All', count: clients.length },
                      { key: 'active', label: lang === 'kh' ? '🟢 កំពុងដំណើរការ' : '🟢 Active', count: clients.filter(c => new Date(c.expiry_date) >= new Date()).length },
                      { key: 'expiring', label: lang === 'kh' ? '⏳ ជិតផុត (≤ ៧ថ្ងៃ)' : '⏳ Expiring (≤ 7d)', count: clients.filter(c => {
                        const today = new Date();
                        const expiry = new Date(c.expiry_date);
                        const diffDays = Math.ceil((expiry.getTime() - today.getTime()) / 86400000);
                        return diffDays >= 0 && diffDays <= 7;
                      }).length },
                      { key: 'expired', label: lang === 'kh' ? '🔴 ផុតកំណត់' : '🔴 Expired', count: clients.filter(c => new Date(c.expiry_date) < new Date()).length },
                      { key: 'pending_slip', label: lang === 'kh' ? '🔔 រង់ចាំ Slip' : '🔔 Pending Slip', count: clients.filter(c => c.slip_status === 'pending').length }
                    ].map((f) => (
                      <button
                        key={f.key}
                        onClick={() => setClientStatusFilter(f.key as any)}
                        className={`px-3 py-2 rounded-xl font-bold transition-all text-xs whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
                          clientStatusFilter === f.key
                            ? 'bg-blue-600 text-white shadow-md shadow-blue-500/25 scale-[1.02]'
                            : (theme === 'dark' ? 'bg-[#0E1420] text-slate-400 hover:text-white border border-slate-800' : 'bg-slate-100 text-slate-600 hover:bg-slate-200')
                        }`}
                      >
                        <span>{f.label}</span>
                        <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-black ${
                          clientStatusFilter === f.key ? 'bg-white/20 text-white' : 'bg-black/10 dark:bg-white/10 text-slate-500 dark:text-slate-400'
                        }`}>
                          {f.count}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* 🌟 Filter Results Info */}
                {(() => {
                  const displayedClients = clients.filter((c) => {
                    if (clientSearchQuery.trim()) {
                      const q = clientSearchQuery.toLowerCase();
                      const nameMatch = (c.client_name || '').toLowerCase().includes(q);
                      const emailMatch = (c.email || '').toLowerCase().includes(q);
                      const phoneMatch = (c.phone || '').toLowerCase().includes(q);
                      const pageMatch = (c.linked_fb_page || '').toLowerCase().includes(q);
                      if (!nameMatch && !emailMatch && !phoneMatch && !pageMatch) return false;
                    }
                    const isExpired = new Date(c.expiry_date) < new Date();
                    const today = new Date();
                    const expiry = new Date(c.expiry_date);
                    const diffDays = Math.ceil((expiry.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
                    const isExpiringSoon = diffDays >= 0 && diffDays <= 7;

                    if (clientStatusFilter === 'active') return !isExpired;
                    if (clientStatusFilter === 'expiring') return isExpiringSoon;
                    if (clientStatusFilter === 'expired') return isExpired;
                    if (clientStatusFilter === 'pending_slip') return c.slip_status === 'pending';
                    return true;
                  });

                  if (loadingClients) {
                    return (
                      <div className="py-20 text-center flex flex-col items-center justify-center gap-3">
                        <div className="w-10 h-10 border-3 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
                        <p className="text-xs text-slate-400 font-bold">កំពុងទាញយកទិន្នន័យអតិថិជនពី Database...</p>
                      </div>
                    );
                  }

                  if (displayedClients.length === 0) {
                    return (
                      <div className={`p-12 text-center rounded-3xl border ${theme === 'dark' ? 'bg-[#0E1420]/60 border-slate-800' : 'bg-slate-50 border-slate-200'}`}>
                        <span className="text-4xl block mb-2">🔍</span>
                        <h4 className="font-bold text-sm text-slate-700 dark:text-slate-300">មិនមានទិន្នន័យអតិថិជនត្រូវនឹងការស្វែងរកនេះទេ</h4>
                        <p className="text-xs text-slate-400 mt-1">សូមសាកល្បងសម្អាត Search ឬជ្រើសរើស Filter "ទាំងអស់"</p>
                      </div>
                    );
                  }

                  return (
                    <>
                      {/* ========================================================= */}
                      {/* 🖥️ Desktop Bento Table View (Hidden on Mobile) */}
                      {/* ========================================================= */}
                      <div className="hidden lg:block rounded-2xl shadow-sm border overflow-hidden border-slate-200 dark:border-slate-800">
                        <div className="overflow-x-auto custom-scrollbar">
                          <table className="w-full text-left border-collapse min-w-[1050px]">
                            <thead>
                              <tr className={`text-[11px] uppercase tracking-wider border-b ${
                                theme === 'dark' ? 'bg-[#161B22] text-slate-400 border-slate-800' : 'bg-slate-100 text-slate-600 border-slate-200'
                              }`}>
                                <th className="py-3.5 px-4 font-black">{lang === 'kh' ? 'ព័ត៌មានអតិថិជន' : 'Client Info'}</th>
                                <th className="py-3.5 px-4 font-black">{lang === 'kh' ? 'គណនី Login & សុវត្ថិភាព' : 'Login & Security'}</th>
                                <th className="py-3.5 px-4 font-black">{lang === 'kh' ? 'Facebook Page ភ្ជាប់' : 'Linked FB Page'}</th>
                                <th className="py-3.5 px-4 font-black">{lang === 'kh' ? 'កញ្ចប់សេវា & តម្លៃ' : 'Plan & Price'}</th>
                                <th className="py-3.5 px-4 font-black">{lang === 'kh' ? 'សុពលភាព & ថ្ងៃផុតកំណត់' : 'Validity & Expiry'}</th>
                                <th className="py-3.5 px-4 font-black text-center">{lang === 'kh' ? 'សកម្មភាពគ្រប់គ្រង' : 'Actions'}</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                              {displayedClients.map((item) => {
                                const isExpired = new Date(item.expiry_date) < new Date();
                                const isPendingSlip = item.slip_status === 'pending';
                                const isHighlighted = highlightedClientId === item.id;

                                const today = new Date();
                                const expiry = new Date(item.expiry_date);
                                const diffTime = expiry.getTime() - today.getTime();
                                const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
                                const isNearExpiry = diffDays >= 0 && diffDays <= 7;

                                const initials = (item.client_name || 'U').slice(0, 2).toUpperCase();

                                return (
                                  <tr 
                                    key={item.id} 
                                    ref={(el) => { clientRowRefs.current[item.id] = el; }}
                                    className={`transition-colors ${isHighlighted ? 'bg-amber-500/20 ring-2 ring-amber-500' : ''} ${
                                      isNearExpiry 
                                        ? (theme === 'dark' ? 'bg-orange-950/30 border-l-4 border-orange-500' : 'bg-orange-50/70 border-l-4 border-orange-500') 
                                        : isPendingSlip 
                                        ? 'bg-rose-500/10 border-l-4 border-rose-500' 
                                        : (theme === 'dark' ? 'hover:bg-[#161B22]/60' : 'hover:bg-slate-50')
                                    }`}
                                  >
                                    {/* 1. ព័ត៌មានអតិថិជន & Avatar ពី Facebook */}
                                    <td className="py-4 px-4">
                                      <div className="flex items-center gap-3">
                                        {(() => {
                                          const fbPic = getClientFbPicture(item);
                                          return fbPic ? (
                                            <div className="relative w-10 h-10 shrink-0">
                                              <img 
                                                loading="lazy" decoding="async" 
                                                src={fbPic} 
                                                alt={item.client_name} 
                                                className="w-10 h-10 rounded-2xl object-cover border-2 border-blue-500/30 shadow-md hover:scale-105 transition-transform" 
                                                onError={(e) => {
                                                  (e.target as HTMLElement).style.display = 'none';
                                                  const fallback = document.getElementById(`avatar-fallback-${item.id}`);
                                                  if (fallback) fallback.style.display = 'flex';
                                                }}
                                              />
                                              <div 
                                                id={`avatar-fallback-${item.id}`} 
                                                style={{ display: 'none' }} 
                                                className="w-10 h-10 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white font-black text-xs items-center justify-center shrink-0 shadow-sm uppercase"
                                              >
                                                {initials}
                                              </div>
                                              {/* Facebook Mini Badge */}
                                              <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-[#1877F2] text-white text-[9px] font-black flex items-center justify-center border border-white dark:border-[#0B0F17] shadow-xs" title="ភ្ជាប់ជាមួយ Facebook">
                                                f
                                              </span>
                                            </div>
                                          ) : (
                                            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white font-black text-xs flex items-center justify-center shrink-0 shadow-sm uppercase">
                                              {initials}
                                            </div>
                                          );
                                        })()}
                                        <div className="min-w-0">
                                          <div className={`font-bold text-[14px] truncate ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>
                                            {item.client_name}
                                          </div>
                                          <button
                                            type="button"
                                            onClick={() => handleCopyClientText(item.phone, 'លេខទូរស័ព្ទ')}
                                            className="text-[11.5px] text-slate-400 hover:text-blue-500 flex items-center gap-1 mt-0.5 transition cursor-pointer"
                                            title="ចុចដើម្បីចម្លងលេខទូរស័ព្ទ"
                                          >
                                            <span>📞</span> <span>{item.phone || 'គ្មានលេខទូរស័ព្ទ'}</span>
                                            {item.phone && <span className="opacity-0 hover:opacity-100 text-[10px]">📋</span>}
                                          </button>
                                        </div>
                                      </div>
                                    </td>
                                    
                                    {/* 2. គណនី Login & Reset Password */}
                                    <td className="py-4 px-4">
                                      <div className="flex items-center gap-1.5">
                                        <span className="text-slate-400 text-xs">✉️</span>
                                        <span className={`text-[12px] font-mono font-medium truncate max-w-[200px] ${theme === 'dark' ? 'text-slate-200' : 'text-slate-800'}`}>
                                          {item.email}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => handleCopyClientText(item.email, 'អ៊ីមែល')}
                                          className="text-slate-400 hover:text-blue-500 text-xs cursor-pointer p-0.5"
                                          title="ចម្លងអ៊ីមែល"
                                        >
                                          📋
                                        </button>
                                      </div>
                                      <div className="mt-1.5 flex items-center gap-1.5 flex-wrap">
                                        <button
                                          type="button"
                                          onClick={async () => {
                                            if (!confirm(`តើបងចង់ផ្ញើលិង្កកំណត់លេខសម្ងាត់ថ្មីទៅកាន់អ៊ីមែល ${item.email} មែនទេ?`)) return;
                                            try {
                                              const res = await fetch('/api/auth/forgot-password', {
                                                method: 'POST',
                                                headers: { 'Content-Type': 'application/json' },
                                                body: JSON.stringify({ email: item.email }),
                                              });
                                              const data = await res.json();
                                              if (!res.ok || !data.success) throw new Error(data.error || 'មិនអាចផ្ញើលិង្កបានទេ');
                                              showToast(`✅ បានផ្ញើលិង្កប្ដូរលេខសម្ងាត់ (សុពលភាព ១៥ នាទី) ទៅកាន់ ${item.email} រួចរាល់!`, "success");
                                            } catch (err: any) {
                                              alert("❌ បរាជ័យ: " + err.message);
                                            }
                                          }}
                                          className="text-[10.5px] font-bold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/60 px-2 py-0.5 rounded-lg hover:bg-blue-100 transition cursor-pointer flex items-center gap-1 w-fit"
                                          title="ផ្ញើអ៊ីមែលឱ្យអតិថិជនប្ដូរលេខសម្ងាត់ដោយខ្លួនឯង"
                                        >
                                          <span>🔑</span> <span>Reset Password</span>
                                        </button>
                                        {isAdmin && (
                                          <button
                                            type="button"
                                            onClick={() => handleResetClientDevices(item)}
                                            title={`Reset ឧបករណ៍ (${Array.isArray(item.active_devices) && item.active_devices.length > 0 ? item.active_devices.join(', ') : 'មិនទាន់មាន'})`}
                                            className="text-[10.5px] font-bold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800/70 px-2 py-0.5 rounded-lg hover:bg-amber-100 dark:hover:bg-amber-900/50 transition cursor-pointer flex items-center gap-1 w-fit whitespace-nowrap"
                                          >
                                            <span>🔓</span>
                                            <span>Reset Device</span>
                                            {Array.isArray(item.active_devices) && item.active_devices.length > 0 && (
                                              <span className="ml-0.5 opacity-90">
                                                ({item.active_devices.map((t: string) => (t === 'phone' ? '📱' : '💻')).join('')})
                                              </span>
                                            )}
                                          </button>
                                        )}
                                      </div>
                                    </td>

                                    {/* 3. Linked Facebook Page & Logo ពី Facebook */}
                                    <td className="py-4 px-4">
                                      {(item.page_name || item.linked_fb_page || item.has_fb_connected) ? (
                                        <div className="flex items-center gap-2.5">
                                          {(() => {
                                            const pageLogo = getClientFbPicture(item);
                                            return pageLogo ? (
                                              <img 
                                                loading="lazy" decoding="async" 
                                                src={pageLogo} 
                                                alt="Page Logo" 
                                                className="w-7 h-7 rounded-full object-cover shrink-0 border border-blue-400/40 shadow-xs" 
                                                onError={(e) => {
                                                  (e.target as HTMLElement).style.display = 'none';
                                                  const fallback = document.getElementById(`pagelogo-fallback-${item.id}`);
                                                  if (fallback) fallback.style.display = 'inline-flex';
                                                }}
                                              />
                                            ) : (
                                              <span className="w-6 h-6 rounded-full bg-[#1877F2] text-white flex items-center justify-center text-[10px] font-bold shrink-0 shadow-xs">
                                                f
                                              </span>
                                            );
                                          })()}
                                          <span 
                                            id={`pagelogo-fallback-${item.id}`} 
                                            style={{ display: 'none' }} 
                                            className="w-6 h-6 rounded-full bg-[#1877F2] text-white items-center justify-center text-[10px] font-bold shrink-0 shadow-xs"
                                          >
                                            f
                                          </span>
                                          <div className="flex flex-col min-w-0">
                                            <span className="text-[12.5px] font-bold truncate max-w-[170px] text-blue-600 dark:text-blue-400">
                                              {item.page_name || item.linked_fb_page || 'Connected'}
                                            </span>
                                            {item.ad_account_id && (
                                              <span className="text-[10px] text-slate-400 font-mono">
                                                ID: {item.ad_account_id}
                                              </span>
                                            )}
                                          </div>
                                        </div>
                                      ) : (
                                        <span className="text-[11px] text-slate-400 italic">មិនទាន់ភ្ជាប់</span>
                                      )}
                                    </td>

                                    {/* 4. Package & Price */}
                                    <td className="py-4 px-4">
                                      <div className="font-bold text-[12.5px] text-slate-800 dark:text-slate-200">
                                        {item.package_name || 'Starter'}
                                      </div>
                                      <div className="text-emerald-500 font-mono font-black text-xs mt-0.5">
                                        ${Number(item.amount || 0).toFixed(2)}
                                      </div>
                                      <div className="text-[10.5px] text-slate-400 mt-1">
                                        🤖 AI ខែនេះ: <strong className={Number(item.ai_usage_count || 0) >= 100 ? 'text-rose-500' : 'text-indigo-400'}>{item.ai_usage_count || 0} ដង</strong>
                                      </div>
                                    </td>

                                    {/* 5. Dates & Status */}
                                    <td className="py-4 px-4">
                                      <div className="text-[11px] text-slate-400">
                                        ផុតកំណត់៖ <strong className={isExpired ? 'text-rose-500' : (theme === 'dark' ? 'text-slate-200' : 'text-slate-700')}>{new Date(item.expiry_date).toLocaleDateString('km-KH')}</strong>
                                      </div>

                                      {/* Remaining Days Pill */}
                                      <div className="mt-1">
                                        {diffDays < 0 ? (
                                          <span className="text-[10px] font-bold text-rose-500 bg-rose-500/10 px-2 py-0.5 rounded-full border border-rose-500/20">
                                            ផុតកំណត់ {Math.abs(diffDays)} ថ្ងៃមុន
                                          </span>
                                        ) : diffDays === 0 ? (
                                          <span className="text-[10px] font-bold text-amber-500 bg-amber-500/10 px-2 py-0.5 rounded-full border border-amber-500/20 animate-pulse">
                                            ផុតកំណត់ថ្ងៃនេះ!
                                          </span>
                                        ) : isNearExpiry ? (
                                          <span className="text-[10px] font-bold text-orange-600 dark:text-orange-400 bg-orange-500/10 px-2 py-0.5 rounded-full border border-orange-500/20">
                                            ⏳ សល់ {diffDays} ថ្ងៃទៀត
                                          </span>
                                        ) : (
                                          <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                                            ✓ សល់ {diffDays} ថ្ងៃទៀត
                                          </span>
                                        )}
                                      </div>

                                      {/* Status Chip */}
                                      <div className="mt-1.5 flex items-center gap-1 flex-wrap">
                                        {item.slip_status === 'pending' && (
                                          <span className="px-2 py-0.5 bg-rose-500/15 text-rose-600 dark:text-rose-400 rounded-full text-[10px] font-black border border-rose-500/30 animate-bounce">
                                            🔔 រង់ចាំ Slip
                                          </span>
                                        )}
                                        {item.slip_status === 'approved' && (
                                          <span className="px-2 py-0.5 bg-blue-500/10 text-blue-500 rounded-full text-[10px] font-bold border border-blue-500/20">
                                            Paid ✓
                                          </span>
                                        )}
                                      </div>
                                    </td>

                                    {/* 6. Actions */}
                                    <td className="py-4 px-4 text-center align-middle">
                                      <div className="flex items-center justify-center gap-1.5 flex-nowrap">
                                        {isAdmin && (
                                          <button
                                            type="button"
                                            onClick={() => handleQuickExtendClient(item, 30)}
                                            title="បន្តសុពលភាព +៣០ ថ្ងៃភ្លាមៗ"
                                            className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition shadow-sm cursor-pointer flex items-center gap-1"
                                          >
                                            <span>⚡</span> <span>+30 ថ្ងៃ</span>
                                          </button>
                                        )}
                                        {item.slip_url && (
                                          <button 
                                            type="button" 
                                            onClick={() => handleOpenSlipModal(item)} 
                                            className={`px-2.5 py-1.5 rounded-xl text-xs font-bold transition shadow-sm cursor-pointer flex items-center gap-1 ${
                                              item.slip_status === 'pending' 
                                                ? 'bg-gradient-to-r from-amber-500 to-rose-600 text-white animate-pulse' 
                                                : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                                            }`}
                                            title="ពិនិត្យមើលរូប Slip បង់ប្រាក់"
                                          >
                                            <span>🧾</span> <span>Slip</span>
                                          </button>
                                        )}
                                        {item.slip_status === 'approved' && (
                                          <button 
                                            type="button" 
                                            onClick={() => {
                                              setSelectedAdminInvoice({
                                                invoiceNumber: `INV-${new Date(item.created_at || Date.now()).getTime().toString().slice(-6)}`,
                                                issueDate: new Date(item.created_at || Date.now()).toLocaleDateString('km-KH', { year: 'numeric', month: 'short', day: 'numeric' }),
                                                clientName: item.client_name || 'អតិថិជន',
                                                clientEmail: item.email,
                                                amount: Number(item.amount || 5.00),
                                                planName: item.package_name || '1Click Boost Ads Subscription',
                                                paymentMethod: item.payment_history?.[0]?.method === 'KHQR_BAKONG' ? 'KHQR (Bakong / ABA)' : 'KHQR / Bank Transfer',
                                                transactionRef: item.payment_history?.[0]?.reference || `REF-${item.id.slice(0, 8).toUpperCase()}`,
                                                status: 'PAID',
                                                expiryDate: new Date(item.expiry_date).toLocaleDateString('km-KH'),
                                                fbPageName: item.linked_fb_page || undefined
                                              });
                                              setIsAdminInvoiceModalOpen(true);
                                            }} 
                                            className="px-2.5 py-1.5 rounded-xl text-xs font-bold transition shadow-sm cursor-pointer flex items-center gap-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700"
                                            title="មើល / បោះពុម្ពវិក្កយបត្រផ្លូវការ"
                                          >
                                            <span>📄</span> <span>Invoice</span>
                                          </button>
                                        )}
                                        <button 
                                          type="button" 
                                          onClick={() => handleOpenEditClient(item)} 
                                          className="p-1.5 rounded-xl text-xs font-bold transition cursor-pointer text-slate-500 hover:text-blue-500 hover:bg-blue-500/10"
                                          title="កែប្រែព័ត៌មានអតិថិជន"
                                        >
                                          ✏️
                                        </button>
                                        <button 
                                          type="button" 
                                          onClick={() => handleDeleteClient(item.id)} 
                                          className="p-1.5 rounded-xl text-xs font-bold transition cursor-pointer text-slate-400 hover:text-rose-500 hover:bg-rose-500/10"
                                          title="លុបគណនី"
                                        >
                                          🗑️
                                        </button>
                                      </div>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>

                      {/* ========================================================= */}
                      {/* 📱 Mobile Client Cards Feed (Ultra Modern Touch View) */}
                      {/* ========================================================= */}
                      <div className="block lg:hidden space-y-3.5">
                        {displayedClients.map((item) => {
                          const isExpired = new Date(item.expiry_date) < new Date();
                          const isPendingSlip = item.slip_status === 'pending';
                          const today = new Date();
                          const expiry = new Date(item.expiry_date);
                          const diffDays = Math.ceil((expiry.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
                          const isNearExpiry = diffDays >= 0 && diffDays <= 7;
                          const initials = (item.client_name || 'U').slice(0, 2).toUpperCase();

                          return (
                            <div 
                              key={item.id}
                              className={`p-4 rounded-2xl border shadow-sm transition-all ${
                                isPendingSlip 
                                  ? 'bg-rose-500/5 border-rose-500/40 ring-1 ring-rose-500/30' 
                                  : isNearExpiry 
                                  ? 'bg-orange-500/5 border-orange-500/40' 
                                  : (theme === 'dark' ? 'bg-[#0E1420] border-slate-800' : 'bg-white border-slate-200')
                              }`}
                            >
                              {/* Card Top: Avatar, Name & Status */}
                              <div className="flex items-start justify-between gap-3 mb-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  {(() => {
                                    const fbPic = getClientFbPicture(item);
                                    return fbPic ? (
                                      <div className="relative w-10 h-10 shrink-0">
                                        <img 
                                          loading="lazy" decoding="async" 
                                          src={fbPic} 
                                          alt={item.client_name} 
                                          className="w-10 h-10 rounded-2xl object-cover border-2 border-blue-500/30 shadow-xs" 
                                          onError={(e) => {
                                            (e.target as HTMLElement).style.display = 'none';
                                            const fallback = document.getElementById(`m-avatar-fallback-${item.id}`);
                                            if (fallback) fallback.style.display = 'flex';
                                          }}
                                        />
                                        <div 
                                          id={`m-avatar-fallback-${item.id}`} 
                                          style={{ display: 'none' }} 
                                          className="w-10 h-10 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white font-black text-xs items-center justify-center shrink-0 uppercase shadow-xs"
                                        >
                                          {initials}
                                        </div>
                                        <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-[#1877F2] text-white text-[9px] font-black flex items-center justify-center border border-white dark:border-[#0E1420]">
                                          f
                                        </span>
                                      </div>
                                    ) : (
                                      <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white font-black text-xs flex items-center justify-center shrink-0 uppercase shadow-xs">
                                        {initials}
                                      </div>
                                    );
                                  })()}
                                  <div className="min-w-0">
                                    <h3 className="font-bold text-sm text-slate-900 dark:text-white truncate">
                                      {item.client_name}
                                    </h3>
                                    <div className="flex items-center gap-1.5 text-xs text-slate-400">
                                      <span>✉️</span>
                                      <span className="truncate max-w-[180px] font-mono text-[11px]">{item.email}</span>
                                    </div>
                                  </div>
                                </div>

                                <div className="shrink-0 flex flex-col items-end gap-1">
                                  {item.slip_status === 'pending' ? (
                                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-rose-500 text-white animate-pulse shadow-xs">
                                      🔔 Slip ថ្មី
                                    </span>
                                  ) : isExpired ? (
                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/10 text-rose-500 border border-rose-500/20">
                                      ផុតកំណត់
                                    </span>
                                  ) : (
                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
                                      សកម្ម ✓
                                    </span>
                                  )}
                                  <span className="text-[11px] font-mono font-bold text-emerald-500">
                                    ${Number(item.amount || 0).toFixed(2)}
                                  </span>
                                </div>
                              </div>

                              {/* Card Info Grid */}
                              <div className="grid grid-cols-2 gap-2 text-xs mb-3">
                                <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800">
                                  <span className="text-[10px] font-bold text-slate-400 uppercase block">ទូរស័ព្ទ</span>
                                  <button
                                    type="button"
                                    onClick={() => handleCopyClientText(item.phone, 'លេខទូរស័ព្ទ')}
                                    className="font-bold text-slate-700 dark:text-slate-300 text-[11px] truncate block text-left"
                                  >
                                    {item.phone || '-'}
                                  </button>
                                </div>

                                <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800">
                                  <span className="text-[10px] font-bold text-slate-400 uppercase block">Facebook Page</span>
                                  <div className="flex items-center gap-1.5 mt-0.5 min-w-0">
                                    {(() => {
                                      const pageLogo = getClientFbPicture(item);
                                      return pageLogo ? (
                                        <img loading="lazy" decoding="async" src={pageLogo} alt="Logo" className="w-4 h-4 rounded-full object-cover shrink-0 border border-blue-400/40" />
                                      ) : (
                                        <span className="w-4 h-4 rounded-full bg-[#1877F2] text-white text-[8px] font-bold flex items-center justify-center shrink-0">f</span>
                                      );
                                    })()}
                                    <span className="font-bold text-blue-600 dark:text-blue-400 text-[11px] truncate block">
                                      {item.page_name || item.linked_fb_page || 'មិនទាន់ភ្ជាប់'}
                                    </span>
                                  </div>
                                </div>

                                <div className="col-span-2 p-2 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800 flex items-center justify-between">
                                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                    ផុតកំណត់៖ <strong className="text-slate-800 dark:text-slate-200">{new Date(item.expiry_date).toLocaleDateString('km-KH')}</strong>
                                  </div>
                                  <div>
                                    {diffDays < 0 ? (
                                      <span className="text-[10px] font-bold text-rose-500 bg-rose-500/10 px-2 py-0.5 rounded-full">
                                        ផុត {Math.abs(diffDays)} ថ្ងៃ
                                      </span>
                                    ) : (
                                      <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full">
                                        ⏳ សល់ {diffDays} ថ្ងៃ
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              {/* Card Action Buttons (Touch Friendly) */}
                              <div className="flex items-center gap-1.5 pt-1 flex-wrap">
                                {isAdmin && (
                                  <button
                                    type="button"
                                    onClick={() => handleQuickExtendClient(item, 30)}
                                    className="flex-1 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition flex items-center justify-center gap-1 shadow-xs cursor-pointer"
                                  >
                                    <span>⚡</span> <span>+30 ថ្ងៃ</span>
                                  </button>
                                )}
                                {isAdmin && (
                                  <button
                                    type="button"
                                    onClick={() => handleResetClientDevices(item)}
                                    className="py-2 px-3 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-xs font-bold transition flex items-center justify-center gap-1 shadow-xs cursor-pointer whitespace-nowrap"
                                  >
                                    <span>🔓</span>
                                    <span>Reset Device</span>
                                    {Array.isArray(item.active_devices) && item.active_devices.length > 0 && (
                                      <span className="ml-0.5">
                                        ({item.active_devices.map((t: string) => (t === 'phone' ? '📱' : '💻')).join('')})
                                      </span>
                                    )}
                                  </button>
                                )}
                                {item.slip_url && (
                                  <button
                                    type="button"
                                    onClick={() => handleOpenSlipModal(item)}
                                    className={`flex-1 py-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1 shadow-xs cursor-pointer ${
                                      item.slip_status === 'pending'
                                        ? 'bg-rose-600 text-white animate-pulse'
                                        : 'bg-indigo-600 text-white'
                                    }`}
                                  >
                                    <span>🧾</span> <span>Slip</span>
                                  </button>
                                )}
                                {item.slip_status === 'approved' && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedAdminInvoice({
                                        invoiceNumber: `INV-${new Date(item.created_at || Date.now()).getTime().toString().slice(-6)}`,
                                        issueDate: new Date(item.created_at || Date.now()).toLocaleDateString('km-KH', { year: 'numeric', month: 'short', day: 'numeric' }),
                                        clientName: item.client_name || 'អតិថិជន',
                                        clientEmail: item.email,
                                        amount: Number(item.amount || 5.00),
                                        planName: item.package_name || '1Click Boost Ads Subscription',
                                        paymentMethod: 'KHQR / Bank Transfer',
                                        transactionRef: `REF-${item.id.slice(0, 8).toUpperCase()}`,
                                        status: 'PAID',
                                        expiryDate: new Date(item.expiry_date).toLocaleDateString('km-KH'),
                                        fbPageName: item.linked_fb_page || undefined
                                      });
                                      setIsAdminInvoiceModalOpen(true);
                                    }}
                                    className="px-3 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 flex items-center gap-1 cursor-pointer"
                                  >
                                    <span>📄</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleOpenEditClient(item)}
                                  className="px-3 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 flex items-center gap-1 cursor-pointer"
                                  title="កែប្រែ"
                                >
                                  <span>✏️</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteClient(item.id)}
                                  className="px-3 py-2 rounded-xl text-xs font-bold bg-rose-50 dark:bg-rose-950/40 text-rose-600 border border-rose-200 dark:border-rose-900/40 flex items-center gap-1 cursor-pointer"
                                  title="លុប"
                                >
                                  <span>🗑️</span>
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </>
                  );
                })()}

                {/* Pop-up បង្កើតគណនីអតិថិជន */}
                {showSubModal && (
                  <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
                    <div className={`rounded-2xl max-w-2xl w-full p-6 shadow-2xl animate-in fade-in zoom-in duration-200 ${theme === 'dark' ? 'bg-[#0D1117] border border-slate-700' : 'bg-white'}`}>
                      <div className="flex justify-between items-center mb-5 border-b pb-3 dark:border-slate-700">
                        <h2 className={`text-lg font-bold flex items-center gap-2 ${theme === 'dark' ? 'text-white' : 'text-gray-800'}`}>
                          <span className="bg-blue-100 text-blue-600 p-1.5 rounded-lg text-sm">🔑</span> បង្កើតគណនីអតិថិជនថ្មី
                        </h2>
                        <button onClick={() => setShowSubModal(false)} className="text-gray-400 hover:text-red-500 text-xl font-bold cursor-pointer">&times;</button>
                      </div>

                      <form onSubmit={handleAddClient} className="space-y-5">
                        
                        {/* ផ្នែកទី១៖ គណនី Login (Account Credentials) */}
                        <div className={`p-4 rounded-xl border ${theme === 'dark' ? 'bg-[#0B0F17] border-slate-700' : 'bg-blue-50/50 border-blue-100'}`}>
                          <h3 className={`text-[13px] font-bold mb-3 uppercase tracking-wider flex items-center gap-1.5 ${theme === 'dark' ? 'text-blue-400' : 'text-blue-600'}`}>
                            1. គណនីសម្រាប់អតិថិជនប្រើប្រាស់
                          </h3>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                              <label className={`block text-xs font-bold mb-1.5 ${theme === 'dark' ? 'text-slate-300' : 'text-gray-700'}`}>អ៊ីមែល (Gmail) <span className="text-red-500">*</span></label>
                              <input type="email" required value={clientEmail} onChange={(e) => setClientEmail(e.target.value)} className={`w-full px-3.5 py-2.5 border rounded-xl text-sm outline-none focus:border-blue-500 font-medium ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-gray-900'}`} placeholder="customer@gmail.com" />
                            </div>
                            <div>
                              <label className={`block text-xs font-bold mb-1.5 ${theme === 'dark' ? 'text-slate-300' : 'text-gray-700'}`}>លេខសម្ងាត់ (Password) <span className="text-red-500">*</span></label>
                              <input type="text" required value={clientPassword} onChange={(e) => setClientPassword(e.target.value)} className={`w-full px-3.5 py-2.5 border rounded-xl text-sm outline-none focus:border-blue-500 font-bold tracking-wide ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-blue-400' : 'bg-white border-slate-300 text-blue-600'}`} placeholder="បង្កើតលេខសម្ងាត់..." />
                            </div>
                          </div>
                        </div>

                        {/* ផ្នែកទី២៖ ព័ត៌មានផ្ទាល់ខ្លួន និង ហ្វេសប៊ុក */}
                        <div className={`p-4 rounded-xl border ${theme === 'dark' ? 'bg-[#0B0F17] border-slate-700' : 'bg-slate-50 border-slate-200'}`}>
                          <h3 className={`text-[13px] font-bold mb-3 uppercase tracking-wider ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>2. ព័ត៌មានអតិថិជន & ការតភ្ជាប់</h3>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                              <label className={`block text-xs font-bold mb-1.5 ${theme === 'dark' ? 'text-slate-300' : 'text-gray-700'}`}>ឈ្មោះអតិថិជន / ហាង <span className="text-red-500">*</span></label>
                              <input type="text" value={clientName} onChange={(e) => setClientName(e.target.value)} required className={`w-full px-3.5 py-2.5 border rounded-xl text-sm outline-none focus:border-blue-500 ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-gray-900'}`} placeholder="ឈ្មោះអតិថិជន..." />
                            </div>
                            <div>
                              <label className={`block text-xs font-bold mb-1.5 ${theme === 'dark' ? 'text-slate-300' : 'text-gray-700'}`}>លេខទូរស័ព្ទ (Phone)</label>
                              <input type="text" value={clientPhone} onChange={(e) => setClientPhone(e.target.value)} className={`w-full px-3.5 py-2.5 border rounded-xl text-sm outline-none focus:border-blue-500 ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-gray-900'}`} placeholder="012 345 678" />
                            </div>
                            <div className="md:col-span-2">
                              <label className={`block text-xs font-bold mb-1.5 ${theme === 'dark' ? 'text-slate-300' : 'text-gray-700'}`}>ភ្ជាប់ទៅកាន់ Facebook Page</label>
                              <select value={linkedFbPage} onChange={(e) => setLinkedFbPage(e.target.value)} className={`w-full px-3.5 py-2.5 border rounded-xl text-sm outline-none cursor-pointer focus:border-blue-500 ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-gray-900'}`}>
                                <option value="">-- អត់ទាន់ចង់ភ្ជាប់ឥឡូវនេះទេ --</option>
                                {pages.map(p => (
                                  <option key={p.id} value={p.id}>{p.name}</option>
                                ))}
                              </select>
                            </div>
                          </div>
                        </div>

                        {/* ផ្នែកទី៣៖ កញ្ចប់ និងការបង់ប្រាក់ */}
                        <div className={`p-4 rounded-xl border ${theme === 'dark' ? 'bg-[#0B0F17] border-slate-700' : 'bg-slate-50 border-slate-200'}`}>
                          <h3 className={`text-[13px] font-bold mb-3 uppercase tracking-wider ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>3. កញ្ចប់សេវាកម្ម & ការទូទាត់</h3>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                              <label className={`block text-xs font-bold mb-1.5 ${theme === 'dark' ? 'text-slate-300' : 'text-gray-700'}`}>ជ្រើសរើសកញ្ចប់សេវា <span className="text-red-500">*</span></label>
                              <select value={packageName} onChange={(e) => { setPackageName(e.target.value); setDurationDays(e.target.value.includes('១ ខែ') ? 30 : e.target.value.includes('៣ ខែ') ? 90 : 365); }} className={`w-full px-3.5 py-2.5 border rounded-xl text-sm outline-none cursor-pointer focus:border-blue-500 ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-gray-900'}`}>
                                <option value="១ ខែ (Standard)">កញ្ចប់ ១ ខែ (៣០ ថ្ងៃ)</option>
                                <option value="៣ ខែ (Pro)">កញ្ចប់ ៣ ខែ (៩០ ថ្ងៃ)</option>
                                <option value="១ ឆ្នាំ (VIP)">កញ្ចប់ ១ ឆ្នាំ (៣៦៥ ថ្ងៃ)</option>
                              </select>
                            </div>
                            <div>
                              <label className={`block text-xs font-bold mb-1.5 ${theme === 'dark' ? 'text-slate-300' : 'text-gray-700'}`}>ទឹកប្រាក់បានបង់ ($) <span className="text-red-500">*</span></label>
                              <div className="relative">
                                <span className="absolute left-3 top-2.5 text-gray-500 font-bold">$</span>
                                <input type="number" required value={amountPaid} onChange={(e) => setAmountPaid(e.target.value)} className={`w-full pl-7 pr-3.5 py-2.5 border rounded-xl text-sm outline-none focus:border-blue-500 font-bold ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-gray-900'}`} placeholder="0.00" />
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Action Buttons */}
                        <div className="flex justify-end gap-3 pt-2">
                          <button type="button" onClick={() => setShowSubModal(false)} className={`px-5 py-2.5 font-bold rounded-xl text-sm transition cursor-pointer border ${theme === 'dark' ? 'bg-[#0D1117] border-slate-600 text-slate-300 hover:bg-[#1C2128]' : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50'}`}>បោះបង់</button>
                          <button type="submit" className="px-8 py-2.5 bg-blue-600 text-white font-bold rounded-xl text-sm hover:bg-blue-700 transition cursor-pointer shadow-md flex items-center gap-2">
                            ✓ រក្សាទុក និង បង្កើតគណនី
                          </button>
                        </div>
                        
                      </form>
                    </div>
                  </div>
                )}
                {/* 🌟 Modal សម្រាប់ Admin មើល Slip និងកែប្រែទឹកប្រាក់មុន Approve */}
                {isSlipModalOpen && selectedClientSlip && (
                  <div className={`fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center z-[99999] ${isSlipModalFullScreen ? 'p-0' : 'p-2 sm:p-4'} animate-in fade-in duration-200`}>
                    <div className={`shadow-2xl border flex flex-col transition-all duration-300 ${
                      isSlipModalFullScreen 
                        ? 'w-screen h-screen max-w-none max-h-none rounded-none p-4 sm:p-6 overflow-y-auto' 
                        : 'rounded-3xl max-w-6xl w-full p-4 sm:p-6 max-h-[92vh] overflow-y-auto custom-scrollbar'
                    } ${theme === 'dark' ? 'bg-[#0D1117] border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-900'}`}>
                      
                      {/* Header */}
                      <div className="flex justify-between items-center mb-4 border-b pb-3 dark:border-slate-700 shrink-0">
                        <div>
                          <h3 className="font-bold text-base sm:text-lg flex items-center gap-2">
                            <span>🧾</span> ពិនិត្យ Slip និងកំណត់ទឹកប្រាក់
                          </h3>
                          <p className="text-xs text-slate-400">អតិថិជន៖ <strong className="text-blue-500">{selectedClientSlip.client_name}</strong> ({selectedClientSlip.email})</p>
                        </div>
                        <div className="flex items-center gap-2">
                          {/* ⛶ Toggle Fullscreen Modal */}
                          <button 
                            type="button"
                            onClick={() => setIsSlipModalFullScreen(prev => !prev)} 
                            className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-blue-500/10 hover:text-blue-500 text-slate-600 dark:text-slate-300 flex items-center gap-1.5 text-xs font-bold transition cursor-pointer border border-slate-200 dark:border-slate-700"
                            title={isSlipModalFullScreen ? "បង្រួមធម្មតា" : "ពង្រីកពេញអេក្រង់ (Fullscreen)"}
                          >
                            <span>{isSlipModalFullScreen ? "🗗" : "⛶"}</span>
                            <span className="hidden sm:inline">{isSlipModalFullScreen ? "បង្រួមធម្មតា" : "ពេញអេក្រង់ (Full Screen)"}</span>
                          </button>

                          <button 
                            type="button"
                            onClick={() => {
                              setIsSlipModalOpen(false);
                              setIsSlipModalFullScreen(false);
                            }} 
                            className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center font-bold text-slate-500 hover:text-red-500 cursor-pointer transition border border-slate-200 dark:border-slate-700"
                            title="បិទ (Close)"
                          >
                            ✕
                          </button>
                        </div>
                      </div>

                      {/* 🌟 2-Column Responsive Layout: Left = Large Slip Viewer, Right = Info & Approval */}
                      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start flex-1 min-h-0">
                        
                        {/* 🌟 Left Column: Large Bank Slip Preview Box */}
                        <div className="lg:col-span-7 flex flex-col h-full space-y-2">
                          <div className="flex items-center justify-between px-1">
                            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                              <span>📷</span> រូបភាព Slip ផ្ទេរប្រាក់
                            </span>
                            <div className="flex items-center gap-2">
                              {selectedClientSlip.slip_url && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => setFullscreenSlipUrl(selectedClientSlip.slip_url)}
                                    className="px-2.5 py-1 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 hover:bg-blue-500/20 text-xs font-bold transition flex items-center gap-1 cursor-pointer"
                                  >
                                    <span>🔍</span> <span>ពង្រីកពេញអេក្រង់</span>
                                  </button>
                                  <a
                                    href={selectedClientSlip.slip_url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 text-xs font-bold transition flex items-center gap-1"
                                    title="បើកមើលក្នុងផ្ទាំងថ្មី"
                                  >
                                    <span>↗</span> <span>Original</span>
                                  </a>
                                </>
                              )}
                            </div>
                          </div>

                          {/* Slip Image Box */}
                          <div 
                            onClick={() => selectedClientSlip.slip_url && setFullscreenSlipUrl(selectedClientSlip.slip_url)}
                            className={`w-full bg-slate-950/90 dark:bg-black rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 flex items-center justify-center relative group select-none ${
                              selectedClientSlip.slip_url ? 'cursor-zoom-in' : ''
                            } ${
                              isSlipModalFullScreen 
                                ? 'h-[calc(100vh-170px)]' 
                                : 'min-h-[380px] sm:min-h-[480px] lg:h-[580px]'
                            }`}
                          >
                            {selectedClientSlip.slip_url ? (
                              <>
                                <img 
                                  loading="lazy" decoding="async" 
                                  src={selectedClientSlip.slip_url} 
                                  alt="Bank Slip" 
                                  className="w-full h-full object-contain p-2 group-hover:scale-[1.01] transition-transform duration-300" 
                                />
                                {/* Overlay Hint */}
                                <div className="absolute bottom-3 bg-black/75 backdrop-blur-md text-white text-[11px] font-bold px-3 py-1.5 rounded-full border border-white/20 opacity-90 group-hover:opacity-100 transition shadow-lg flex items-center gap-1.5 pointer-events-none">
                                  <span>🔍</span> ចុចលើរូបភាពដើម្បីមើលពេញអេក្រង់ (Click to View Fullscreen)
                                </div>
                              </>
                            ) : (
                              <div className="flex flex-col items-center justify-center text-slate-400 gap-2 p-6 text-center">
                                <span className="text-4xl">🧾</span>
                                <p className="text-xs font-medium">អតិថិជនរូបនេះមិនទាន់បាន Upload រូបភាព Slip មកទីកាន់ប្រព័ន្ធនៅឡើយទេ។</p>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* 🌟 Right Column: Payment Info Details, Custom Amount & Actions */}
                        <div className="lg:col-span-5 flex flex-col space-y-4">
                          <div className={`p-4 rounded-2xl border text-xs space-y-3 ${theme === 'dark' ? 'bg-[#0B0F17] border-slate-700 text-slate-300' : 'bg-slate-50 border-slate-200 text-slate-600'}`}>
                            <div className="flex justify-between items-center">
                              <span className="text-slate-400">កញ្ចប់សេវា៖</span>
                              <span className="font-bold text-slate-900 dark:text-white">{selectedClientSlip.package_name || 'Starter'}</span>
                            </div>
                            
                            {/* 🌟 ប្រអប់ឱ្យ Admin វាយបញ្ចូលទឹកប្រាក់ (អាចកែប្រែ / Discount បាន) */}
                            <div className="flex justify-between items-center pt-2 border-t border-slate-200 dark:border-slate-700">
                              <span className="font-bold text-slate-700 dark:text-slate-300 uppercase">ទឹកប្រាក់អនុម័ត ($)៖</span>
                              <div className="relative w-36">
                                <span className="absolute left-3 top-2 font-bold text-emerald-500">$</span>
                                <input 
                                  type="number" 
                                  id="adminCustomAmount" 
                                  step="0.01"
                                  defaultValue={selectedClientSlip.amount || 5.00} 
                                  className={`w-full pl-7 pr-3 py-1.5 rounded-xl border text-sm outline-none font-bold text-emerald-500 ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900'}`}
                                />
                              </div>
                            </div>

                            <div className="flex justify-between items-center">
                              <span className="text-slate-400">ស្ថានភាព Slip ចុងក្រោយ៖</span>
                              <span className={`font-bold px-2.5 py-0.5 rounded-full text-[11px] ${
                                selectedClientSlip.slip_status === 'approved' 
                                  ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/30' 
                                  : 'bg-amber-500/10 text-amber-500 border border-amber-500/30'
                              }`}>
                                {selectedClientSlip.slip_status === 'approved' ? 'បានទូទាត់ប្រាក់ ✓' : 'រង់ចាំការអនុម័ត (Pending)'}
                              </span>
                            </div>
                          </div>

                          {/* 🌟 ផ្នែកតារាងប្រវត្តិបង់ប្រាក់ និងប៊ូតុង Approve / Reject សម្រាប់ Admin */}
                          <div className="space-y-2">
                            <h4 className="font-bold text-xs uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                              <span>📜</span> ប្រវត្តិការទូទាត់ប្រាក់ទាំងអស់របស់អតិថិជន
                            </h4>

                            <div className={`rounded-xl border overflow-hidden ${theme === 'dark' ? 'bg-[#0B0F17] border-slate-700' : 'bg-white border-slate-200'}`}>
                              <div className="overflow-x-auto">
                                <table className="w-full text-left border-collapse text-xs">
                                  <thead>
                                    <tr className={`border-b uppercase ${theme === 'dark' ? 'bg-[#1C2128] text-slate-300 border-slate-700' : 'bg-slate-100 text-slate-600 border-slate-200'}`}>
                                      <th className="py-2.5 px-3 font-bold">កាលបរិច្ឆេទ</th>
                                      <th className="py-2.5 px-3 font-bold">ទឹកប្រាក់</th>
                                      <th className="py-2.5 px-3 font-bold">Slip</th>
                                      <th className="py-2.5 px-3 font-bold text-center">សកម្មភាព</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
                                    {(() => {
                                      const records = selectedClientSlip.payment_history || (selectedClientSlip.slip_url ? [{
                                        date: selectedClientSlip.created_at || new Date().toISOString(),
                                        amount: selectedClientSlip.amount || 0,
                                        slip_url: selectedClientSlip.slip_url,
                                        status: selectedClientSlip.slip_status || 'pending'
                                      }] : []);

                                      return records.length === 0 ? (
                                        <tr>
                                          <td colSpan={4} className="text-center py-6 text-slate-400 italic">គ្មានប្រវត្តិទូទាត់ប្រាក់</td>
                                        </tr>
                                      ) : (
                                        records.map((rec: any, idx: number) => (
                                          <tr key={idx} className={`transition ${theme === 'dark' ? 'hover:bg-[#1C2128]' : 'hover:bg-slate-50'}`}>
                                            <td className="py-2.5 px-3 font-medium">
                                              {new Date(rec.date).toLocaleDateString('km-KH')}
                                            </td>
                                            <td className="py-2.5 px-3 font-bold text-emerald-500">
                                              ${Number(rec.amount || 0).toFixed(2)}
                                            </td>
                                            <td className="py-2.5 px-3">
                                              {rec.slip_url ? (
                                                <button 
                                                  type="button"
                                                  onClick={() => setFullscreenSlipUrl(rec.slip_url)}
                                                  className="text-blue-500 hover:underline font-bold flex items-center gap-1 cursor-pointer"
                                                >
                                                  <span>👁️</span> Slip
                                                </button>
                                              ) : '-'}
                                            </td>
                                            <td className="py-2.5 px-3 text-center">
                                              <div className="flex items-center justify-center gap-1.5">
                                                {rec.status === 'approved' ? (
                                                  <span className="px-2 py-0.5 bg-emerald-500/10 text-emerald-500 rounded font-bold text-[10px]">Approved ✓</span>
                                                ) : rec.status === 'rejected' ? (
                                                  <span className="px-2 py-0.5 bg-red-500/10 text-red-500 rounded font-bold text-[10px]">Rejected ✕</span>
                                                ) : (
                                                  <>
                                                    {/* 🌟 ប៊ូតុង Approve */}
                                                    <button 
                                                      type="button"
                                                      onClick={async () => {
                                                        try {
                                                          const customAmountEl = document.getElementById('adminCustomAmount') as HTMLInputElement;
                                                          const finalAmount = customAmountEl ? Number(customAmountEl.value) || 0 : (selectedClientSlip.amount || 0);
                                                          const updatedHist = records.map((r: any, i: number) => i === idx ? { ...r, amount: finalAmount, status: 'approved' } : r);

                                                          const res = await authFetch('/api/admin/clients', {
                                                            method: 'PATCH',
                                                            headers: { 'Content-Type': 'application/json' },
                                                            body: JSON.stringify({
                                                              id: selectedClientSlip.id,
                                                              action: 'approve_slip',
                                                              withExtension: true,
                                                              amount: finalAmount,
                                                              payment_history: updatedHist,
                                                            }),
                                                          });
                                                          const json = await res.json();
                                                          if (!res.ok || !json.success) throw new Error(json.error || 'Approve failed');

                                                          setClients(prev => prev.map(c => c.id === selectedClientSlip.id ? { ...c, slip_status: 'approved', status: 'active' } : c));

                                                          showToast(`✅ បាន Approve ទឹកប្រាក់ $${finalAmount.toFixed(2)} និងបន្តសេវា ៣០ថ្ងៃជោគជ័យ!`, "success");
                                                          setIsSlipModalOpen(false);
                                                          setIsSlipModalFullScreen(false);
                                                          fetchClients();
                                                        } catch (err: any) {
                                                          alert("Error: " + err.message);
                                                        }
                                                      }}
                                                      className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold text-[11px] transition shadow-xs cursor-pointer flex items-center gap-1"
                                                    >
                                                      <span>✓</span> Approve
                                                    </button>

                                                    {/* 🌟 ប៊ូតុង Reject */}
                                                    <button 
                                                      type="button"
                                                      onClick={async () => {
                                                        if (!confirm("តើបងពិតជាចង់ Reject Slip នេះមែនទេ?")) return;
                                                        try {
                                                          const updatedHist = records.map((r: any, i: number) => i === idx ? { ...r, status: 'rejected' } : r);

                                                          const res = await authFetch('/api/admin/clients', {
                                                            method: 'PATCH',
                                                            headers: { 'Content-Type': 'application/json' },
                                                            body: JSON.stringify({
                                                              id: selectedClientSlip.id,
                                                              action: 'reject_slip',
                                                              payment_history: updatedHist,
                                                            }),
                                                          });
                                                          const json = await res.json();
                                                          if (!res.ok || !json.success) throw new Error(json.error || 'Reject failed');

                                                          setClients(prev => prev.map(c => c.id === selectedClientSlip.id ? { ...c, slip_status: 'rejected' } : c));

                                                          showToast("❌ បាន Reject Slip រួចរាល់!", "error");
                                                          setIsSlipModalOpen(false);
                                                          setIsSlipModalFullScreen(false);
                                                          fetchClients();
                                                        } catch (err: any) {
                                                          alert("Error: " + err.message);
                                                        }
                                                      }}
                                                      className="px-2.5 py-1 bg-red-600 hover:bg-red-700 text-white rounded-lg font-bold text-[11px] transition shadow-xs cursor-pointer flex items-center gap-1"
                                                    >
                                                      <span>✕</span> Reject
                                                    </button>
                                                  </>
                                                )}
                                              </div>
                                            </td>
                                          </tr>
                                        ))
                                      );
                                    })()}
                                  </tbody>
                                </table>
                              </div>
                            </div>
                          </div>

                          {/* Footer Actions */}
                          <div className="flex gap-3 pt-2">
                            <button 
                              type="button" 
                              onClick={() => {
                                setIsSlipModalOpen(false);
                                setIsSlipModalFullScreen(false);
                              }} 
                              className="w-full py-3 rounded-xl font-bold text-xs border border-slate-300 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                            >
                              បិទ (Close)
                            </button>
                          </div>
                        </div>

                      </div>

                    </div>
                  </div>
                )}

                {/* 🌟 Dedicated 100% Fullscreen Lightbox សម្រាប់មើលរូបភាព Slip ពេញអេក្រង់ធំទូលាយ */}
                {fullscreenSlipUrl && (
                  <div 
                    className="fixed inset-0 z-[100005] bg-black/95 backdrop-blur-md flex flex-col items-center justify-between p-3 sm:p-5 animate-in fade-in duration-200 select-none"
                    onClick={() => setFullscreenSlipUrl(null)}
                  >
                    {/* Top Bar */}
                    <div className="w-full flex items-center justify-between px-2 sm:px-6 py-2 text-white z-10 shrink-0" onClick={e => e.stopPropagation()}>
                      <div className="flex items-center gap-3">
                        <span className="text-2xl">🧾</span>
                        <div>
                          <h4 className="font-black text-sm sm:text-base">រូបភាព Slip ពេញអេក្រង់ (Full Screen Slip)</h4>
                          <p className="text-xs text-slate-400">អតិថិជន៖ <strong className="text-blue-400">{selectedClientSlip?.client_name}</strong> ({selectedClientSlip?.email})</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <a 
                          href={fullscreenSlipUrl} 
                          target="_blank" 
                          rel="noopener noreferrer" 
                          className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition flex items-center gap-1.5 border border-white/15 cursor-pointer"
                        >
                          <span>↗</span> បើកក្នុងផ្ទាំងថ្មី
                        </a>
                        <button 
                          type="button"
                          onClick={() => setFullscreenSlipUrl(null)}
                          className="w-10 h-10 rounded-xl bg-white/10 hover:bg-rose-600 text-white flex items-center justify-center font-black text-lg transition cursor-pointer border border-white/15"
                          title="បិទ (ESC)"
                        >
                          ✕
                        </button>
                      </div>
                    </div>

                    {/* Centered Large High-Res Image */}
                    <div className="flex-1 w-full flex items-center justify-center p-2 sm:p-4 overflow-hidden" onClick={e => e.stopPropagation()}>
                      <img 
                        loading="lazy" decoding="async" 
                        src={fullscreenSlipUrl} 
                        alt="Bank Slip Fullscreen" 
                        className="max-h-[86vh] max-w-[96vw] object-contain rounded-2xl shadow-[0_0_60px_rgba(0,0,0,0.9)] border border-white/10"
                      />
                    </div>

                    {/* Bottom Helper Hint */}
                    <div className="text-xs text-slate-400 text-center py-1 flex items-center gap-2 shrink-0">
                      <span>💡 ចុចលើកន្លែងទទេ ឬចុចប៊ូតុង ✕ / ចុច ESC ដើម្បីបិទត្រឡប់មកវិញ</span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ========================================================= */}
            {/* ផ្ទាំងទូទាត់ប្រាក់ និង Scan QR Code សម្រាប់អតិថិជន (PAYMENTS TAB) */}
            {/* ========================================================= */}
            {activeTab === "PAYMENTS" && (
              <PaymentsTab
                lang={lang}
                theme={theme}
                isAdmin={isAdmin}
                adminQrUrl={adminQrUrl}
                handleUploadAdminQR={handleUploadAdminQR}
                clients={clients}
                fetchClients={fetchClients}
                showToast={showToast}
                onPaymentSuccess={() => {
                  fetchClients();
                  fetchClientExpiry();
                }}
              />
            )}

            {/* ========================================================= */}
            {/* ផ្ទាំងបង្កើតយុទ្ធនាការ (CREATE) - Dark Mode Supported */}
            {/* ========================================================= */}
            {activeTab === "CREATE" && (
              <form onSubmit={handleAutoBoost} className="grid grid-cols-1 xl:grid-cols-12 gap-6 animate-in fade-in duration-200 w-full items-start">
                
                {/* ========================================== */}
                {/* 🌟 ផ្នែកខាងឆ្វេង (Left Column): យក 7 ផ្នែក */}
                {/* ========================================== */}
                <div className="xl:col-span-7 flex flex-col gap-6 w-full min-w-0">
                  
                  {/* --- {lang === 'kh' ? '១. ព័ត៌មានយុទ្ធនាការ' : '1. Campaign Details'} Card --- */}
                  <div className={`p-6 rounded-2xl shadow-sm border flex flex-col gap-5 w-full transition-colors ${theme === 'dark' ? 'bg-[#0D1117] border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-800'}`}>
                    
                    {/* ============================================== */}
                    {/* 🌟 AI Auto-Fill Smart Box (សម្រាប់អ្នកថ្មីងាយស្រួលប្រើ) */}
                    {/* ============================================== */}
                    <div className={`p-5 rounded-2xl border mb-4 shadow-sm ${theme === 'dark' ? 'bg-gradient-to-r from-indigo-950/40 to-purple-950/40 border-indigo-900/50 text-white' : 'bg-gradient-to-r from-indigo-50/80 to-purple-50/80 border-indigo-100 text-slate-900'}`}>
                      <div className="flex items-center gap-3 mb-3">
                        <div className="w-9 h-9 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-xl flex items-center justify-center text-white text-lg shadow-md">✨</div>
                        <div>
                          <h4 className="font-bold text-[14px]">ជំនួយការ AI Auto-Fill (សម្រាប់អ្នកមិនសូវចេះប៊ូត)</h4>
                          <p className="text-xs opacity-75">គ្រាន់តែវាយឈ្មោះផលិតផល AI នឹងជួយរៀបចំការកំណត់ទាំងអស់ជូនដោយស្វ័យប្រវត្តិ</p>
                        </div>
                      </div>

                      <div className="flex gap-2 flex-col sm:flex-row">
                        <input 
                          type="text"
                          value={autoFillInput}
                          onChange={(e) => setAutoFillInput(e.target.value)}
                          placeholder="ឧ. លក់ស្បែកជើងកីឡាបុរស, សម្លៀកបំពាក់នារី..."
                          className={`w-full border rounded-xl p-3 text-sm outline-none font-medium shadow-xs ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white placeholder-slate-400 focus:border-indigo-400' : 'bg-white border-slate-300 text-slate-800 focus:border-indigo-500'}`}
                        />
                        
                        <button 
                          type="button"
                          onClick={handleAiAutoFill}
                          disabled={isAutoFilling || !autoFillInput.trim() || !canUseAutoFill} // 👈 ថែម !canUseAutoFill ត្រង់នេះ
                          className={`px-6 py-3 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 transition shadow-md shadow-indigo-500/20 shrink-0 cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5 ${!canUseAutoFill ? 'grayscale cursor-not-allowed' : ''}`} // 👈 ថែម style តិចតួច
                        >
                          {isAutoFilling ? (
                            <><div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div><span>កំពុងគិត...</span></>
                          ) : !canUseAutoFill ? (
                            <><span>⏳</span><span>សាកល្បងម្ដងទៀតនៅថ្ងៃស្អែក</span></> // 👈 ប្តូរអត្ថបទពេល disabled
                          ) : (
                            <><span>⚡</span><span>AI Auto-Fill</span></>
                          )}
                        </button>
                      </div>
                    </div>
                    
                    <div className="flex justify-between items-center border-b pb-3">
                      <h3 className={`font-bold flex items-center gap-2 text-[15px] ${theme === 'dark' ? 'text-white' : 'text-slate-800'}`}>
                        <span className={`p-1.5 rounded-xl ${theme === 'dark' ? 'bg-[#1C2128]' : 'bg-slate-100'}`}>📁</span> {lang === 'kh' ? '១. ព័ត៌មានយុទ្ធនាការ' : '1. Campaign Details'}
                      </h3>
                      <button
                        type="button"
                        onClick={() => setShowAdvancedSettings(!showAdvancedSettings)}
                        className="text-[12px] font-bold text-blue-600 hover:text-blue-700 flex items-center gap-1.5 cursor-pointer bg-blue-50 dark:bg-blue-950/40 px-3 py-1.5 rounded-xl transition-all"
                      >
                        <span>{showAdvancedSettings ? "▲ បិទព័ត៌មានលម្អិត" : "⚙️ បើកទម្លាក់មើលបន្ថែម"}</span>
                      </button>
                    </div>

                    <div>
                      <label className={`block text-sm font-semibold mb-1.5 ${theme === 'dark' ? 'text-slate-300' : 'text-slate-600'}`}>{lang === 'kh' ? 'ឈ្មោះយុទ្ធនាការ' : 'Campaign Name'}</label>
                      <input id="boost-field-campaign-name" type="text" value={campaignName} onChange={(e) => saveParam("campaignName", e.target.value, setCampaignName)} className={`w-full border rounded-xl p-3 outline-none focus:border-blue-500 font-semibold ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'}`} />
                    </div>
                    
                    {showAdvancedSettings && (
                      <div className="flex flex-col gap-4 p-4 rounded-xl border bg-slate-50/80 dark:bg-[#0B0F17] border-slate-200 dark:border-slate-700 animate-in slide-in-from-top-2 duration-200">
                        <div className="flex gap-4 flex-col sm:flex-row">
                          <div className="flex-1 min-w-0">
                            <label className={`block text-sm font-semibold mb-1.5 ${theme === 'dark' ? 'text-slate-300' : 'text-slate-600'}`}>Objective</label>
                            <select value={objective} onChange={(e) => saveParam("obj", e.target.value, setObjective)} className={`w-full border rounded-xl p-3 outline-none ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900'}`}>
                              <option value="ENGAGEMENT">💬 Engagement</option>
                            </select>
                          </div>
                          <div className="flex-1 min-w-0">
                            <label className={`block text-sm font-semibold mb-1.5 ${theme === 'dark' ? 'text-slate-300' : 'text-slate-600'}`}>Conversion Location</label>
                            <select value={conversionLocation} onChange={(e) => saveParam("conversionLoc", e.target.value, setConversionLocation)} className={`w-full border rounded-xl p-3 outline-none ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900'}`}>
                              <option value="MESSAGES">📨 Message destinations</option>
                              <option value="ON_AD">👍 On your ad</option>
                            </select>
                          </div>
                        </div>

                        <div className={`p-4 rounded-xl border ${theme === 'dark' ? 'bg-blue-950/20 border-blue-900' : 'bg-[#f2f6fc] border-blue-100'}`}>
                          <label className={`block text-sm font-bold mb-1 ${theme === 'dark' ? 'text-white' : 'text-slate-800'}`}>Performance goal</label>
                          <p className={`text-[12px] mb-3 ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>How you measure success for your ads.</p>
                          <select value={performanceGoal} onChange={(e) => saveParam("performanceGoal", e.target.value, setPerformanceGoal)} className={`w-full border rounded-xl p-3 text-sm outline-none focus:border-blue-500 shadow-sm font-semibold cursor-pointer ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-700'}`}>
                            <option value="CONVERSATIONS">💬 Maximize number of conversations</option>
                            <option value="LEAD_GENERATION">📝 Maximize number of leads through messaging</option>
                            <option value="LINK_CLICKS">🔗 Maximize number of link clicks</option>
                            <option value="POST_ENGAGEMENT">👍 Maximize engagement with a post</option>
                          </select>
                        </div>
                      </div>
                    )}
                    
                    <div className={`p-4 rounded-xl border mt-1 ${theme === 'dark' ? 'bg-[#0B0F17] border-slate-700' : 'bg-slate-50 border-slate-200'}`}>
                      <label className={`block text-sm font-bold mb-2 ${theme === 'dark' ? 'text-white' : 'text-slate-800'}`}>{lang === 'kh' ? 'ទឹកលុយចំណាយ' : 'Budget Strategy'}</label>
                      <div className="flex flex-col sm:flex-row gap-3">
                        <div className="flex-1 min-w-0">
                          <select value={budgetType} onChange={(e) => saveParam("budgetType", e.target.value, setBudgetType)} className={`w-full border rounded-xl p-3 text-sm outline-none font-medium cursor-pointer ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900'}`}>
                            <option value="DAILY">Daily budget</option>
                            <option value="LIFETIME">Lifetime budget</option>
                          </select>
                        </div>
                        <div className="flex-1 relative min-w-0">
                          <span className="absolute left-3.5 top-3 font-bold text-slate-500">$</span>
                          <input id="boost-field-budget" type="number" min="1" step="0.5" value={budget} onChange={(e) => saveParam("budget", e.target.value, setBudget)} className={`w-full border rounded-xl p-3 pl-8 text-sm outline-none font-bold focus:border-blue-500 ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-800'}`} />
                        </div>
                      </div>

                      {budgetType === "LIFETIME" && (
                        <div className="mt-4 flex flex-col gap-3">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-3">
                              <label className={`text-sm font-medium ${theme === 'dark' ? 'text-slate-300' : 'text-slate-600'}`}>ដំណើរការរយៈពេល (ថ្ងៃ)៖</label>
                              <input
                                type="number"
                                min="1"
                                disabled={useCustomScheduleDates}
                                value={duration}
                                onChange={(e) => saveParam("duration", e.target.value, setDuration)}
                                className={`w-24 border rounded-xl p-2.5 text-sm outline-none text-center font-bold focus:border-blue-500 disabled:opacity-50 ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900'}`}
                              />
                            </div>
                            <label className="flex items-center gap-2 cursor-pointer select-none text-xs font-semibold">
                              <input
                                type="checkbox"
                                checked={useCustomScheduleDates}
                                onChange={(e) => {
                                  const checked = e.target.checked;
                                  setUseCustomScheduleDates(checked);
                                  if (checked && !customStartDateTime) {
                                    const startD = new Date(Date.now() + 15 * 60000);
                                    const endD = new Date(startD.getTime() + (Number(duration) || 5) * 86400000);
                                    const toLocalInput = (dt: Date) => {
                                      const pad = (n: number) => String(n).padStart(2, '0');
                                      return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
                                    };
                                    setCustomStartDateTime(toLocalInput(startD));
                                    setCustomEndDateTime(toLocalInput(endD));
                                  }
                                }}
                                className="w-4 h-4 accent-blue-600 rounded cursor-pointer"
                              />
                              <span className={theme === 'dark' ? 'text-slate-300' : 'text-slate-700'}>
                                📅 កំណត់ថ្ងៃ-ម៉ោងចាប់ផ្តើម & បញ្ចប់ផ្ទាល់
                              </span>
                            </label>
                          </div>

                          {useCustomScheduleDates && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div>
                                <label className={`block text-xs font-semibold mb-1 ${theme === 'dark' ? 'text-slate-400' : 'text-slate-600'}`}>
                                  Start date & time (ចាប់ផ្តើម)
                                </label>
                                <input
                                  type="datetime-local"
                                  value={customStartDateTime}
                                  onChange={(e) => setCustomStartDateTime(e.target.value)}
                                  className={`w-full border rounded-xl p-2.5 text-xs font-bold outline-none ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900'}`}
                                />
                              </div>
                              <div>
                                <label className={`block text-xs font-semibold mb-1 ${theme === 'dark' ? 'text-slate-400' : 'text-slate-600'}`}>
                                  End date & time (បញ្ចប់)
                                </label>
                                <input
                                  type="datetime-local"
                                  value={customEndDateTime}
                                  onChange={(e) => setCustomEndDateTime(e.target.value)}
                                  className={`w-full border rounded-xl p-2.5 text-xs font-bold outline-none ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900'}`}
                                />
                              </div>
                            </div>
                          )}
                          
                          {(() => {
                            const hasCustomRange = Boolean(useCustomScheduleDates && customStartDateTime && customEndDateTime);
                            const startMs = hasCustomRange ? new Date(customStartDateTime).getTime() : NaN;
                            const endMs = hasCustomRange ? new Date(customEndDateTime).getTime() : NaN;
                            const isInvalidCustomRange = hasCustomRange && (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs < startMs + 3600000);
                            const effectiveDays =
                              hasCustomRange && !isInvalidCustomRange
                                ? Math.max(0.05, (endMs - startMs) / 86400000)
                                : Math.max(1, Number(duration) || 1);
                            const avgPerDay = (Number(budget) || 0) / effectiveDays;
                            const isLowBudget = (Number(budget) || 0) > 0 && avgPerDay < 1;

                            return (
                              <div className={`text-[13px] p-3.5 rounded-xl border flex flex-col gap-1 shadow-sm ${theme === 'dark' ? 'bg-blue-950/20 border-blue-800 text-slate-300' : 'bg-blue-50 border-blue-100 text-slate-700'}`}>
                                <div className={`font-bold flex items-center gap-1 ${theme === 'dark' ? 'text-blue-400' : 'text-blue-700'}`}>
                                  <span>📅 ព័ត៌មានសង្ខេបការចំណាយ៖</span>
                                </div>
                                <div>
                                  • រយៈពេលដំណើរការ៖{' '}
                                  {hasCustomRange && !isInvalidCustomRange ? (
                                    <span className="font-bold">
                                      {new Date(customStartDateTime).toLocaleString('km-KH', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })} → {new Date(customEndDateTime).toLocaleString('km-KH', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })} ({effectiveDays.toFixed(1)} ថ្ងៃ)
                                    </span>
                                  ) : (
                                    <>
                                      <span className="font-bold">{duration} ថ្ងៃ</span> (ចាប់ពីថ្ងៃនេះ ដល់ថ្ងៃទី {(() => {
                                        const d = new Date();
                                        d.setDate(d.getDate() + (Number(duration) || 1));
                                        return d.toLocaleDateString('km-KH', { month: 'long', day: 'numeric', year: 'numeric' });
                                      })()})
                                    </>
                                  )}
                                </div>
                                <div>
                                  • ថវិកាសរុបត្រូវកាត់អស់៖ <span className="font-bold text-red-500">${Number(budget || 0).toFixed(2)}</span>{' '}
                                  (ប្រហែល <span className={`font-bold ${isLowBudget ? 'text-amber-600 dark:text-amber-400' : ''}`}>${avgPerDay.toFixed(2)}</span> ក្នុងមួយថ្ងៃ)
                                </div>
                                {isInvalidCustomRange && (
                                  <div className="mt-1 text-xs font-bold text-rose-600 dark:text-rose-400">
                                    ⚠️ ថ្ងៃ-ម៉ោងបញ្ចប់ ត្រូវតែយូរជាងថ្ងៃ-ម៉ោងចាប់ផ្ដើមយ៉ាងតិច ១ ម៉ោង!
                                  </div>
                                )}
                                {!isInvalidCustomRange && isLowBudget && (
                                  <div className="mt-1 text-xs font-semibold text-amber-700 dark:text-amber-300">
                                    ⚠️ ចំណាំ៖ ថវិកាជាមធ្យមទាបជាង <strong>$1.00/ថ្ងៃ</strong> — Meta អាចបដិសេធ ឬដើរយឺត! គួរដាក់យ៉ាងតិច ${(Math.ceil(effectiveDays)).toFixed(2)}។
                                  </div>
                                )}
                              </div>
                            );
                          })()}

                          {/* ⏰ Facebook-style 7x24 Ad Scheduling Grid */}
                          <div
                            className={`p-3.5 rounded-xl border transition-colors ${theme === 'dark' ? 'bg-[#11161F] border-slate-700' : 'bg-white border-slate-200'}`}
                            onMouseUp={() => setGridDragState((prev) => ({ ...prev, active: false }))}
                            onMouseLeave={() => setGridDragState((prev) => ({ ...prev, active: false }))}
                            onTouchEnd={() => setGridDragState((prev) => ({ ...prev, active: false }))}
                            onTouchCancel={() => setGridDragState((prev) => ({ ...prev, active: false }))}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <label className="flex items-center gap-2 cursor-pointer select-none">
                                <input
                                  type="checkbox"
                                  checked={scheduleEnabled}
                                  onChange={(e) => {
                                    const checked = e.target.checked;
                                    setScheduleEnabled(checked);
                                    if (typeof window !== 'undefined') localStorage.setItem('scheduleEnabled', String(checked));
                                  }}
                                  className="w-4 h-4 accent-blue-600 rounded cursor-pointer"
                                />
                                <span className={`text-sm font-bold ${theme === 'dark' ? 'text-white' : 'text-slate-800'}`}>
                                  ⏰ កំណត់ម៉ោងដំណើរការ (Ad Scheduling ដូច Facebook)
                                </span>
                              </label>
                              {scheduleEnabled && (
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const next = Array.from({ length: 7 }, () =>
                                        Array.from({ length: 24 }, (_, h) => h >= 6 && h < 23)
                                      );
                                      setScheduleGrid(next);
                                      if (typeof window !== 'undefined') localStorage.setItem('scheduleGrid', JSON.stringify(next));
                                    }}
                                    className={`text-[11px] font-semibold px-2 py-1 rounded-lg border transition-colors cursor-pointer ${theme === 'dark' ? 'bg-indigo-950/50 border-indigo-700 text-indigo-300 hover:bg-indigo-900/60' : 'bg-indigo-50 border-indigo-200 text-indigo-700 hover:bg-indigo-100'}`}
                                  >
                                    🌙 សម្រាក 11PM–6AM
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const next = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => true));
                                      setScheduleGrid(next);
                                      if (typeof window !== 'undefined') localStorage.setItem('scheduleGrid', JSON.stringify(next));
                                    }}
                                    className={`text-[11px] font-semibold px-2 py-1 rounded-lg border transition-colors cursor-pointer ${theme === 'dark' ? 'bg-emerald-950/50 border-emerald-700 text-emerald-300 hover:bg-emerald-900/60' : 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'}`}
                                  >
                                    ☀️ ២៤ម៉ោងពេញ
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const next = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => false));
                                      setScheduleGrid(next);
                                      if (typeof window !== 'undefined') localStorage.setItem('scheduleGrid', JSON.stringify(next));
                                    }}
                                    className={`text-[11px] font-semibold px-2 py-1 rounded-lg border transition-colors cursor-pointer ${theme === 'dark' ? 'bg-slate-800 border-slate-600 text-slate-300 hover:bg-slate-700' : 'bg-slate-100 border-slate-300 text-slate-700 hover:bg-slate-200'}`}
                                  >
                                    🧹 សម្អាត
                                  </button>
                                </div>
                              )}
                            </div>

                            {scheduleEnabled && (
                              <div className="mt-3 flex flex-col gap-2.5">
                                <p className={`text-[11px] ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>
                                  ចុច ឬ អូសលើប្រអប់ពណ៌ខៀវ = <strong>ដំណើរការ</strong> | ប្រអប់ប្រផេះ = <strong>សម្រាក</strong> (ចុចឈ្មោះថ្ងៃ ឬលេខម៉ោងដើម្បីបើក/បិទទាំងជួរ)
                                </p>

                                <div className="overflow-x-auto pb-1 select-none">
                                  <div className="min-w-[540px]">
                                    {/* Hour Header Row */}
                                    <div className="grid grid-cols-[64px_repeat(24,minmax(0,1fr))] gap-[2px] mb-1">
                                      <div className="text-[10px] font-bold text-slate-400 flex items-center">ថ្ងៃ / ម៉ោង</div>
                                      {Array.from({ length: 24 }, (_, h) => (
                                        <button
                                          key={h}
                                          type="button"
                                          title={`ចុចដើម្បីបើក/បិទម៉ោង ${String(h).padStart(2, '0')}:00 គ្រប់ថ្ងៃ`}
                                          onClick={() => {
                                            const allOn = scheduleGrid.every((r) => r[h]);
                                            const next = scheduleGrid.map((r) => {
                                              const copy = [...r];
                                              copy[h] = !allOn;
                                              return copy;
                                            });
                                            setScheduleGrid(next);
                                            if (typeof window !== 'undefined') localStorage.setItem('scheduleGrid', JSON.stringify(next));
                                          }}
                                          className={`text-[9px] font-bold py-0.5 rounded text-center cursor-pointer transition-colors ${
                                            theme === 'dark'
                                              ? 'text-slate-400 hover:bg-slate-800 hover:text-white'
                                              : 'text-slate-500 hover:bg-slate-200 hover:text-slate-900'
                                          }`}
                                        >
                                          {String(h).padStart(2, '0')}
                                        </button>
                                      ))}
                                    </div>

                                    {/* 7 Days Rows (Mon -> Sun like Facebook Ads Manager) */}
                                    {[
                                      { id: 1, label: 'ច័ន្ទ' },
                                      { id: 2, label: 'អង្គារ' },
                                      { id: 3, label: 'ពុធ' },
                                      { id: 4, label: 'ព្រហស្បតិ៍' },
                                      { id: 5, label: 'សុក្រ' },
                                      { id: 6, label: 'សៅរ៍' },
                                      { id: 0, label: 'អាទិត្យ' },
                                    ].map((day) => {
                                      const row = scheduleGrid[day.id] || Array(24).fill(false);
                                      const allDayOn = row.every(Boolean);
                                      return (
                                        <div key={day.id} className="grid grid-cols-[64px_repeat(24,minmax(0,1fr))] gap-[2px] mb-[2px]">
                                          <button
                                            type="button"
                                            title={`ចុចដើម្បីបើក/បិទថ្ងៃ ${day.label} ទាំងមូល`}
                                            onClick={() => {
                                              const next = scheduleGrid.map((r, idx) =>
                                                idx === day.id ? Array(24).fill(!allDayOn) : r
                                              );
                                              setScheduleGrid(next);
                                              if (typeof window !== 'undefined') localStorage.setItem('scheduleGrid', JSON.stringify(next));
                                            }}
                                            className={`text-[11px] font-bold px-1.5 py-1 rounded text-left truncate cursor-pointer transition-colors ${
                                              theme === 'dark'
                                                ? 'text-slate-300 hover:bg-slate-800'
                                                : 'text-slate-700 hover:bg-slate-100'
                                            }`}
                                          >
                                            {day.label}
                                          </button>
                                          {Array.from({ length: 24 }, (_, h) => {
                                            const active = Boolean(row[h]);
                                            return (
                                              <div
                                                key={h}
                                                data-sched-day={day.id}
                                                data-sched-hour={h}
                                                title={`${day.label} ${String(h).padStart(2, '0')}:00 - ${String(h + 1).padStart(2, '0')}:00 (${active ? 'ដំណើរការ' : 'សម្រាក'})`}
                                                onMouseDown={(e) => {
                                                  e.preventDefault();
                                                  const newVal = !active;
                                                  setGridDragState({ active: true, value: newVal });
                                                  const next = scheduleGrid.map((r, idx) => {
                                                    if (idx !== day.id) return r;
                                                    const copy = [...r];
                                                    copy[h] = newVal;
                                                    return copy;
                                                  });
                                                  setScheduleGrid(next);
                                                  if (typeof window !== 'undefined') localStorage.setItem('scheduleGrid', JSON.stringify(next));
                                                }}
                                                onMouseEnter={() => {
                                                  if (!gridDragState.active) return;
                                                  if (row[h] === gridDragState.value) return;
                                                  const next = scheduleGrid.map((r, idx) => {
                                                    if (idx !== day.id) return r;
                                                    const copy = [...r];
                                                    copy[h] = gridDragState.value;
                                                    return copy;
                                                  });
                                                  setScheduleGrid(next);
                                                  if (typeof window !== 'undefined') localStorage.setItem('scheduleGrid', JSON.stringify(next));
                                                }}
                                                onTouchStart={() => {
                                                  const newVal = !active;
                                                  setGridDragState({ active: true, value: newVal });
                                                  const next = scheduleGrid.map((r, idx) => {
                                                    if (idx !== day.id) return r;
                                                    const copy = [...r];
                                                    copy[h] = newVal;
                                                    return copy;
                                                  });
                                                  setScheduleGrid(next);
                                                  if (typeof window !== 'undefined') localStorage.setItem('scheduleGrid', JSON.stringify(next));
                                                }}
                                                onTouchMove={(e) => {
                                                  if (!gridDragState.active || !e.touches?.[0]) return;
                                                  const touch = e.touches[0];
                                                  const el = document.elementFromPoint(touch.clientX, touch.clientY) as HTMLElement | null;
                                                  const dAttr = el?.getAttribute('data-sched-day');
                                                  const hAttr = el?.getAttribute('data-sched-hour');
                                                  if (dAttr === null || hAttr === null || dAttr === undefined || hAttr === undefined) return;
                                                  const td = Number(dAttr);
                                                  const th = Number(hAttr);
                                                  if (Number.isNaN(td) || Number.isNaN(th) || td < 0 || td > 6 || th < 0 || th > 23) return;
                                                  if (scheduleGrid[td]?.[th] === gridDragState.value) return;
                                                  e.preventDefault();
                                                  const next = scheduleGrid.map((r, idx) => {
                                                    if (idx !== td) return r;
                                                    const copy = [...r];
                                                    copy[th] = gridDragState.value;
                                                    return copy;
                                                  });
                                                  setScheduleGrid(next);
                                                  if (typeof window !== 'undefined') localStorage.setItem('scheduleGrid', JSON.stringify(next));
                                                }}
                                                className={`h-6 rounded-[3px] cursor-pointer transition-colors touch-none ${
                                                  active
                                                    ? 'bg-blue-600 hover:bg-blue-500'
                                                    : theme === 'dark'
                                                    ? 'bg-slate-800/80 hover:bg-slate-700'
                                                    : 'bg-slate-200/80 hover:bg-slate-300'
                                                }`}
                                              />
                                            );
                                          })}
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>

                                {(() => {
                                  const activeCount = scheduleGrid.reduce(
                                    (sum, r) => sum + r.filter(Boolean).length,
                                    0
                                  );
                                  const restCount = 168 - activeCount;
                                  return (
                                    <div className={`text-xs p-2.5 rounded-lg border flex flex-wrap items-center justify-between gap-2 ${theme === 'dark' ? 'bg-emerald-950/20 border-emerald-800/60 text-emerald-300' : 'bg-emerald-50 border-emerald-200 text-emerald-800'}`}>
                                      {activeCount === 0 ? (
                                        <span className="text-red-500 font-bold">⚠️ សូមជ្រើសរើសយ៉ាងហោចណាស់ ១ ម៉ោង!</span>
                                      ) : (
                                        <span>
                                          ✅ ដំណើរការ <strong>{activeCount} ម៉ោង</strong>/សប្តាហ៍ • 💤 សម្រាក <strong>{restCount} ម៉ោង</strong>/សប្តាហ៍ (តាមម៉ោងអ្នកមើល — ឧ. ម៉ោងកម្ពុជា UTC+7)
                                        </span>
                                      )}
                                    </div>
                                  );
                                })()}
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                      {budgetType === "DAILY" && (
                        <p className={`mt-2.5 text-[11px] ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>
                          💡 ចង់កំណត់ម៉ោង/ថ្ងៃសម្រាក (ឧ. សម្រាក 11PM–6AM)? សូមប្តូរទៅ <strong>Lifetime budget</strong>។
                        </p>
                      )}
                    </div>
                  </div>

                  {/* --- ២. Ad Set Details --- */}
                  <div className={`p-6 rounded-2xl shadow-sm border flex flex-col gap-5 w-full min-w-0 transition-colors ${theme === 'dark' ? 'bg-[#0D1117] border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-800'}`}>
                    <h3 className={`font-bold border-b pb-3 flex items-center gap-2 text-[15px] ${theme === 'dark' ? 'border-slate-700 text-white' : 'border-slate-200 text-slate-800'}`}>
                      <span className={`p-1.5 rounded-xl ${theme === 'dark' ? 'bg-[#1C2128]' : 'bg-slate-100'}`}>🎯</span> {lang === 'kh' ? '២. ការកំណត់គោលដៅ' : '2. Ad Set (Targeting & Placements)'}
                    </h3>

                    <div>
                      <label className={`block text-sm font-semibold mb-1.5 ${theme === 'dark' ? 'text-slate-300' : 'text-slate-600'}`}>Ad set name</label>
                      <input type="text" value={adsetName} onChange={(e) => saveParam("adsetName", e.target.value, setAdsetName)} className={`w-full border rounded-xl p-3 outline-none focus:border-blue-500 font-semibold ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'}`} />
                    </div>
                    
                    <div className="flex gap-4 flex-col sm:flex-row">
                      <div className="flex-1 min-w-0">
                        <label className={`block text-sm font-semibold mb-1.5 ${theme === 'dark' ? 'text-slate-300' : 'text-slate-600'}`}>Locations</label>
                        <select id="boost-field-location" value={location} onChange={(e) => saveParam("location", e.target.value, setLocation)} className={`w-full border rounded-xl p-3 outline-none text-sm font-medium ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900'}`}>
                          <option value="CAMBODIA">📍 ទូទាំងប្រទេសកម្ពុជា</option>
                          <option value="PHNOM_PENH">🏙️ រាជធានីភ្នំពេញ</option>
                          <option value="SIEM_REAP">🏛️ ខេត្តសៀមរាប</option>
                          <option value="BATTAMBANG">🌾 ខេត្តបាត់ដំបង</option>
                          <option value="SIANOUKVILLE">🌊 ខេត្តព្រះសីហនុ</option>
                          <option value="KAMPOT">🌴 ខេត្តកំពត</option>
                          <option value="KAMPONG_CHAM">🌳 ខេត្តកំពង់ចាម</option>
                          <option value="KAMPONG_SPEU">⛰️ ខេត្តកំពង់ស្ពឺ</option>
                          <option value="KAMPONG_THOM">🌾 ខេត្តកំពង់ធំ</option>
                          <option value="KANDAL">🏘️ ខេត្តកណ្ដាល</option>
                          <option value="KOH_KONG">🏝️ ខេត្តកោះកុង</option>
                          <option value="KRATIE">🌿 ខេត្តក្រចេះ</option>
                          <option value="MONDUL_KIRI">🌲 ខេត្តមណ្ឌលគីរី</option>
                          <option value="PREY_VENG">🌾 ខេត្តព្រៃវែង</option>
                          <option value="PURSAT">🏞️ ខេត្តពោធិ៍សាត់</option>
                          <option value="RATANAK_KIRI">🌲 ខេត្តរតនគីរី</option>
                          <option value="STUNG_TRENG">🌊 ខេត្តស្ទឹងត្រែង</option>
                          <option value="SVAY_RIENG">🛣️ ខេត្តស្វាយរៀង</option>
                          <option value="TAKEV">🏺 ខេត្តតាកែវ</option>
                          <option value="ODOR_MEANCHEY">🌳 ខេត្តឧត្តរមានជ័យ</option>
                          <option value="KEP">🏖️ ខេត្តកែប</option>
                          <option value="PAILIN">💎 ខេត្តប៉ៃលិន</option>
                          <option value="PREAH_VIHEAR">🏛️ ខេត្តព្រះវិហារ</option>
                          <option value="TBONG_KHMUM">🌴 ខេត្តត្បូងឃ្មុំ</option>
                          <option value="BANTEAY_MEANCHEY">🌾 ខេត្តបន្ទាយមានជ័យ</option>
                          <option value="KAMPONG_CHHNANG">🏺 ខេត្តកំពង់ឆ្នាំង</option>
                        </select>
                      </div>
                      <div className="flex-1 min-w-0">
                        <label className={`block text-sm font-semibold mb-1.5 ${theme === 'dark' ? 'text-slate-300' : 'text-slate-600'}`}>Gender</label>
                        <select value={gender} onChange={(e) => saveParam("gender", e.target.value, setGender)} className={`w-full border rounded-xl p-3 outline-none text-sm ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900'}`}>
                          <option value="ALL">All genders</option>
                          <option value="MALE">Men</option>
                          <option value="FEMALE">Women</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className={`block text-sm font-semibold mb-1.5 ${theme === 'dark' ? 'text-slate-300' : 'text-slate-600'}`}>Age</label>
                      <div className="flex items-center gap-3">
                        <input id="boost-field-age" type="number" min="13" max="65" value={ageMin} onChange={(e) => saveParam("ageMin", e.target.value, setAgeMin)} className={`w-full border rounded-xl p-3 outline-none text-center ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900'}`} />
                        <span className="text-slate-400 font-bold">-</span>
                        <input type="number" min="13" max="65" value={ageMax} onChange={(e) => saveParam("ageMax", e.target.value, setAgeMax)} className={`w-full border rounded-xl p-3 outline-none text-center ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900'}`} />
                      </div>
                    </div>

                    <div>
                      <label className={`block text-sm font-semibold mb-1.5 ${theme === 'dark' ? 'text-slate-300' : 'text-slate-600'}`}>Detailed Targeting (Interests)</label>
                      
                      <div className="flex gap-2 flex-wrap sm:flex-nowrap">
                        <input
                          id="boost-field-targeting"
                          type="text"
                          value={interestQuery}
                          onChange={(e) => {
                            setInterestQuery(e.target.value);
                            localStorage.setItem("interestQuery", e.target.value);
                          }}
                          placeholder="Search interests (e.g. Shoes, Footwear)..."
                          className={`w-full border rounded-xl p-3 text-sm outline-none focus:border-blue-500 shadow-sm font-medium ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white placeholder-slate-400' : 'bg-white border-slate-300 text-slate-800'}`}
                        />
                        
                        <button
                          type="button"
                          onClick={async () => {
                            if (!interestQuery.trim()) { alert("⚠️ សូមវាយពាក្យគន្លឹះចូលក្នុងប្រអប់ជាមុនសិន!"); return; }
                            try {
                              const res = await authFetch(`/api/interests?q=${encodeURIComponent(interestQuery)}`);
                              const result = await res.json();
                              if (result.success && result.data.length > 0) {
                                const proKeywords = result.data.map((item: any) => item.name).join(", ");
                                setTargeting(proKeywords);
                                localStorage.setItem("targeting", proKeywords);
                                alert(`🔥 ទាញយក AI Pro - Fill ចំនួន ${result.data.length} ដោយជោគជ័យ!`);
                              } else { alert("⚠️ រកមិនឃើញទិន្នន័យទេ: " + (result.error || "Unknown error")); }
                            } catch (err) { console.error("Error:", err); }
                          }}
                          className="bg-gradient-to-r from-emerald-600 to-teal-600 text-white px-4 py-2.5 rounded-xl text-xs font-bold hover:from-emerald-700 hover:to-teal-700 transition shrink-0 cursor-pointer shadow-sm"
                        >
                          AI Pro - Fill
                        </button>

                        <button
                          type="button"
                          onClick={() => { setTargeting(""); localStorage.removeItem("targeting"); }}
                          className={`px-4 py-2.5 rounded-xl text-xs font-bold transition shrink-0 cursor-pointer shadow-sm ${theme === 'dark' ? 'bg-slate-700 hover:bg-slate-600 text-slate-200' : 'bg-slate-200 hover:bg-slate-300 text-slate-700'}`}
                        >
                          Clear
                        </button>
                      </div>

                      <textarea 
                        rows={3}
                        value={targeting} 
                        onChange={(e) => { setTargeting(e.target.value); localStorage.setItem("targeting", e.target.value); }} 
                        className={`w-full border rounded-xl p-3 mt-2 outline-none focus:border-blue-500 text-sm font-medium resize-y shadow-inner ${theme === 'dark' ? 'bg-[#0B0F17] border-slate-700 text-slate-200 placeholder-slate-500' : 'bg-slate-50 border-slate-300 text-slate-700'}`} 
                        placeholder="Selected keywords will appear here and sync to Ad Set..."
                      />
                    </div>

                    <div className={`border rounded-xl overflow-visible mt-2 flex-1 ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>
                      
                      {/* Placements Dropdown Header ជាមួយនឹង Smart Presets ធំជាងមុន */}
                      <div className={`p-3.5 border-b flex flex-wrap justify-between items-center select-none transition-colors gap-3 ${theme === 'dark' ? 'bg-[#1C2128] border-slate-700 text-white' : 'bg-slate-100 border-slate-200 text-slate-800'}`}>
                        
                        <div id="boost-field-placement" onClick={() => setShowPlacementsSection(!showPlacementsSection)} className="flex items-center gap-2 cursor-pointer">
                          <label className="block text-[14px] font-extrabold cursor-pointer tracking-wide">
                            📍 Placements
                          </label>
                        </div>
                        
                        <div className="flex items-center gap-3">
                          
                          {/* 🌟 ប៊ូតុង Boost រូបភាព (ទំហំធំ) */}
                          <button 
                            type="button"
                            onClick={(e) => { e.stopPropagation(); setPresetModalOpen('photo'); }}
                            className="px-5 py-2.5 min-w-[125px] justify-center rounded-xl text-[13px] font-bold btn-futuristic-emerald btn-shimmer flex items-center gap-2 cursor-pointer shadow-md"
                          >
                            <span className="relative z-10 flex items-center gap-1.5">
                              <span className="text-[15px] leading-none">🖼️</span> 
                              <span className="tracking-wide">រូបភាព</span>
                            </span>
                          </button>

                          {/* 🌟 ប៊ូតុង Boost វីដេអូ (ទំហំធំ) */}
                          <button 
                            type="button"
                            onClick={(e) => { e.stopPropagation(); setPresetModalOpen('video'); }}
                            className="px-5 py-2.5 min-w-[125px] justify-center rounded-xl text-[13px] font-bold btn-futuristic-indigo btn-shimmer flex items-center gap-2 cursor-pointer shadow-md"
                          >
                            <span className="relative z-10 flex items-center gap-1.5">
                              <span className="text-[15px] leading-none">🎬</span> 
                              <span className="tracking-wide">វីដេអូ</span>
                            </span>
                          </button>

                          <button 
                            type="button" 
                            onClick={() => setShowPlacementsSection(!showPlacementsSection)}
                            className="text-xs font-bold text-blue-600 hover:text-blue-700 hover:underline flex items-center gap-1 cursor-pointer ml-1 transition-colors"
                          >
                            {showPlacementsSection ? "▲ លាក់" : "⚙️ បើកមើល"}
                          </button>
                        </div>

                      </div>

                      {showPlacementsSection && (
                        <div className={`p-4 flex flex-col gap-4 animate-in slide-in-from-top-2 duration-200 ${theme === 'dark' ? 'bg-[#0D1117]' : 'bg-white'}`}>
                          <select 
                            value={placementType} 
                            onChange={(e) => saveParam("placementType", e.target.value, setPlacementType)} 
                            className="..."
                          >
                            <option value="ADVANTAGE">✨ Advantage+ placements</option>
                            <option value="MANUAL">⚙️ Manual placements</option>
                        </select>

                          {placementType === "MANUAL" && (
                            <div className={`flex flex-col gap-4 pt-4 border-t animate-in fade-in text-sm ${theme === 'dark' ? 'border-slate-700' : 'border-slate-100'}`}>
                              
                              {/* Devices and OS */}
                              <div className={`rounded-xl border shadow-sm transition-all ${theme === 'dark' ? 'bg-[#0B0F17] border-slate-700' : 'bg-slate-50 border-slate-200'}`}>
                                <div className="flex justify-between items-center p-3.5 cursor-pointer select-none" onClick={() => setShowDevices(!showDevices)}>
                                    <h4 className={`font-bold ${theme === 'dark' ? 'text-slate-200' : 'text-slate-700'}`}>Devices and operating systems</h4>
                                    <span className="text-slate-500 font-black text-xs">{showDevices ? '▲' : '▼'}</span>
                                </div>
                                
                                {showDevices && (
                                    <div className="flex flex-col gap-3 px-3.5 pb-4 animate-in fade-in slide-in-from-top-2">
                                      <select value={deviceType} onChange={(e) => saveParam("deviceType", e.target.value, setDeviceType)} className={`w-full border rounded-xl p-2.5 outline-none cursor-pointer shadow-sm ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-700'}`}>
                                          <option value="ALL">All devices (recommended)</option>
                                          <option value="MOBILE">Mobile</option>
                                          <option value="DESKTOP">Desktop</option>
                                      </select>
                                      <select value={osType} onChange={(e) => saveParam("osType", e.target.value, setOsType)} className={`w-full border rounded-xl p-2.5 outline-none cursor-pointer shadow-sm ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-700'}`}>
                                          <option value="ALL">All mobile devices</option>
                                          <option value="ANDROID">Android devices only</option>
                                          <option value="IOS">iOS devices only</option>
                                          <option value="FEATURE">Feature phones only</option>
                                      </select>
                                      <label className={`flex items-center gap-2 mt-1 cursor-pointer font-medium select-none ${theme === 'dark' ? 'text-slate-300' : 'text-slate-700'}`}>
                                          <input 
                                            type="checkbox" 
                                            checked={wifiOnly} 
                                            onChange={(e) => { 
                                              setWifiOnly(e.target.checked); 
                                              localStorage.setItem("wifiOnly", String(e.target.checked)); 
                                            }} 
                                            className={`w-4 h-4 rounded text-blue-600 focus:ring-blue-500 cursor-pointer ${theme === 'dark' ? 'border-slate-600 bg-[#1C2128]' : 'border-slate-300'}`} 
                                          /> 
                                          Only when connected to Wi-Fi
                                      </label>
                                    </div>
                                )}
                              </div>

                              {/* Platforms */}
                              <div className={`border rounded-xl shadow-sm transition-all ${theme === 'dark' ? 'bg-[#0D1117] border-slate-700' : 'bg-white border-slate-200'}`}>
                                <div className={`p-3.5 font-bold flex justify-between cursor-pointer select-none ${theme === 'dark' ? 'bg-[#1C2128] text-slate-200' : 'bg-slate-50 text-slate-700'}`} onClick={() => setShowPlatforms(!showPlatforms)}>
                                    Platforms <span className="text-slate-500 font-black text-xs">{showPlatforms ? '▲' : '▼'}</span>
                                </div>
                                
                                {showPlatforms && (
                                  <div className={`p-4 grid grid-cols-2 gap-y-4 gap-x-2 font-medium animate-in fade-in slide-in-from-top-2 ${theme === 'dark' ? 'text-slate-300' : 'text-slate-700'}`}>
                                    <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={platforms.facebook} onChange={() => handlePlatformChange('facebook')} className="w-4 h-4 text-blue-600 rounded border-slate-500" /> Facebook</label>
                                    <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={platforms.instagram} onChange={() => handlePlatformChange('instagram')} className="w-4 h-4 text-blue-600 rounded border-slate-500" /> Instagram</label>
                                    <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={platforms.audienceNetwork} onChange={() => handlePlatformChange('audienceNetwork')} className="w-4 h-4 text-blue-600 rounded border-slate-500" /> Audience Network</label>
                                    <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={platforms.messenger} onChange={() => handlePlatformChange('messenger')} className="w-4 h-4 text-blue-600 rounded border-slate-500" /> Messenger</label>
                                    <label className="flex items-center gap-2 cursor-not-allowed opacity-40"><input type="checkbox" disabled checked={false} className="w-4 h-4 rounded border-slate-500 bg-slate-500/20" /> WhatsApp</label>
                                    <label className="flex items-center gap-2 cursor-not-allowed opacity-40"><input type="checkbox" disabled checked={false} className="w-4 h-4 rounded border-slate-500 bg-slate-500/20" /> Threads</label>
                                  </div>
                                )}
                              </div>

                              {/* Placement Controls */}
                              <div className={`border rounded-xl shadow-sm mb-2 transition-all ${theme === 'dark' ? 'bg-[#0D1117] border-slate-700' : 'bg-white border-slate-200'}`}>
                                <div className={`p-3.5 font-bold flex justify-between items-center cursor-pointer select-none ${theme === 'dark' ? 'bg-[#1C2128] text-slate-200' : 'bg-slate-50 text-slate-700'}`} onClick={() => setShowPlacementCtrls(!showPlacementCtrls)}>
                                    <span className="flex items-center gap-1">Placement controls <span className="w-3.5 h-3.5 rounded-full bg-slate-400 text-[9px] flex items-center justify-center font-bold text-white">i</span></span>
                                    <span className="text-slate-500 font-black text-xs">{showPlacementCtrls ? '▲' : '▼'}</span>
                                </div>
                                
                                {showPlacementCtrls && (
                                  <div className={`flex flex-col divide-y animate-in fade-in slide-in-from-top-2 ${theme === 'dark' ? 'divide-slate-700' : 'divide-slate-100'}`}>
                                    
                                    {/* Feeds */}
                                    <div>
                                        <div className={`p-3.5 flex justify-between items-center transition-colors ${theme === 'dark' ? 'hover:bg-[#1C2128]' : 'hover:bg-slate-50'}`}>
                                          <div className="flex items-center gap-3">
                                            <input type="checkbox" checked={isGroupChecked('feeds')} onChange={(e) => handleGroupToggle('feeds', e.target.checked)} className="w-4 h-4 text-blue-600 rounded border-slate-500 cursor-pointer" />
                                            <span className={`font-semibold cursor-pointer select-none ${theme === 'dark' ? 'text-slate-200' : 'text-slate-700'}`} onClick={() => toggleAccordion('feeds')}>🪟 Feeds</span>
                                          </div>
                                          <div className="cursor-pointer px-2" onClick={() => toggleAccordion('feeds')}>
                                            <span className="text-slate-500 font-black text-[10px]">{expandedPlacements.feeds ? '▲' : '▼'}</span>
                                          </div>
                                        </div>
                                        {expandedPlacements.feeds && (
                                          <div className={`px-10 pb-4 pt-2 flex flex-col gap-3.5 text-[13px] font-medium ${theme === 'dark' ? 'bg-[#0B0F17] text-slate-400' : 'bg-slate-50/50 text-slate-600'}`}>
                                            <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.fb_feed} onChange={()=>handleDetailedPlacementChange('fb_feed')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Facebook Feed</label>
                                            <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.fb_profile} onChange={()=>handleDetailedPlacementChange('fb_profile')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Facebook profile feed</label>
                                            <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.ig_feed} onChange={()=>handleDetailedPlacementChange('ig_feed')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Instagram feed</label>
                                            <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.ig_profile} onChange={()=>handleDetailedPlacementChange('ig_profile')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Instagram profile feed</label>
                                            <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.fb_marketplace} onChange={()=>handleDetailedPlacementChange('fb_marketplace')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Facebook Marketplace</label>
                                            <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.fb_right_col} onChange={()=>handleDetailedPlacementChange('fb_right_col')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Facebook right column</label>
                                            <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.ig_explore} onChange={()=>handleDetailedPlacementChange('ig_explore')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Instagram Explore home</label>
                                            <label className="flex items-center gap-3 cursor-pointer opacity-50"><input type="checkbox" disabled checked={detailedPlacements.fb_business} className="w-4 h-4 rounded border-slate-500 bg-slate-500/20" /> Facebook Business Explore</label>
                                            <label className="flex items-center gap-3 cursor-pointer opacity-50"><input type="checkbox" disabled checked={detailedPlacements.threads_feed} className="w-4 h-4 rounded border-slate-500 bg-slate-500/20" /> Threads feed</label>
                                            <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.fb_notifications} onChange={()=>handleDetailedPlacementChange('fb_notifications')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Facebook Notifications</label>
                                          </div>
                                        )}
                                    </div>

                                    {/* Stories, Status, Reels */}
                                    <div>
                                        <div className={`p-3.5 flex justify-between items-center transition-colors ${theme === 'dark' ? 'hover:bg-[#1C2128]' : 'hover:bg-slate-50'}`}>
                                          <div className="flex items-center gap-3">
                                            <input type="checkbox" checked={isGroupChecked('stories')} onChange={(e) => handleGroupToggle('stories', e.target.checked)} className="w-4 h-4 text-blue-600 rounded border-slate-500 cursor-pointer" />
                                            <span className={`font-semibold cursor-pointer select-none ${theme === 'dark' ? 'text-slate-200' : 'text-slate-700'}`} onClick={() => toggleAccordion('stories')}>📱 Stories, Status, Reels</span>
                                          </div>
                                          <div className="cursor-pointer px-2" onClick={() => toggleAccordion('stories')}>
                                            <span className="text-slate-500 font-black text-[10px]">{expandedPlacements.stories ? '▲' : '▼'}</span>
                                          </div>
                                        </div>
                                        {expandedPlacements.stories && (
                                          <div className={`px-10 pb-4 pt-2 flex flex-col gap-3.5 text-[13px] font-medium ${theme === 'dark' ? 'bg-[#0B0F17] text-slate-400' : 'bg-slate-50/50 text-slate-600'}`}>
                                            <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.ig_stories} onChange={()=>handleDetailedPlacementChange('ig_stories')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Instagram Stories</label>
                                            <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.fb_stories} onChange={()=>handleDetailedPlacementChange('fb_stories')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Facebook Stories</label>
                                            <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.msg_stories} onChange={()=>handleDetailedPlacementChange('msg_stories')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Messenger Stories</label>
                                            <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.ig_reels} onChange={()=>handleDetailedPlacementChange('ig_reels')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Instagram Reels</label>
                                            <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.fb_reels} onChange={()=>handleDetailedPlacementChange('fb_reels')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Facebook Reels</label>
                                            <label className="flex items-center gap-3 cursor-not-allowed opacity-50"><input type="checkbox" disabled checked={detailedPlacements.wa_status} className="w-4 h-4 rounded border-slate-500 bg-slate-500/20" /> WhatsApp Status</label>
                                          </div>
                                        )}
                                    </div>

                                    {/* In-stream ads for reels */}
                                    <div>
                                        <div className={`p-3.5 flex justify-between items-center transition-colors ${theme === 'dark' ? 'hover:bg-[#1C2128]' : 'hover:bg-slate-50'}`}>
                                          <div className="flex items-center gap-3">
                                            <input type="checkbox" checked={isGroupChecked('instream')} onChange={(e) => handleGroupToggle('instream', e.target.checked)} className="w-4 h-4 text-blue-600 rounded border-slate-500 cursor-pointer" />
                                            <span className={`font-semibold cursor-pointer select-none ${theme === 'dark' ? 'text-slate-200' : 'text-slate-700'}`} onClick={() => toggleAccordion('instream')}>▷ In-stream ads for reels</span>
                                          </div>
                                          <div className="cursor-pointer px-2" onClick={() => toggleAccordion('instream')}>
                                            <span className="text-slate-500 font-black text-[10px]">{expandedPlacements.instream ? '▲' : '▼'}</span>
                                          </div>
                                        </div>
                                        {expandedPlacements.instream && (
                                          <div className={`px-10 pb-4 pt-2 flex flex-col gap-3.5 text-[13px] font-medium ${theme === 'dark' ? 'bg-[#0B0F17] text-slate-400' : 'bg-slate-50/50 text-slate-600'}`}>
                                            <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.instream_reels} onChange={()=>handleDetailedPlacementChange('instream_reels')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> In-stream for Reels</label>
                                            <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.fb_reels_ads} onChange={()=>handleDetailedPlacementChange('fb_reels_ads')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Ads on Facebook Reels</label>
                                          </div>
                                        )}
                                    </div>

                                    {/* Search results */}
                                    <div>
                                        <div className={`p-3.5 flex justify-between items-center transition-colors ${theme === 'dark' ? 'hover:bg-[#1C2128]' : 'hover:bg-slate-50'}`}>
                                          <div className="flex items-center gap-3">
                                            <input type="checkbox" checked={isGroupChecked('search')} onChange={(e) => handleGroupToggle('search', e.target.checked)} className="w-4 h-4 text-blue-600 rounded border-slate-500 cursor-pointer" />
                                            <span className={`font-semibold cursor-pointer select-none ${theme === 'dark' ? 'text-slate-200' : 'text-slate-700'}`} onClick={() => toggleAccordion('search')}>🔍 Search results</span>
                                          </div>
                                          <div className="cursor-pointer px-2" onClick={() => toggleAccordion('search')}>
                                            <span className="text-slate-500 font-black text-[10px]">{expandedPlacements.search ? '▲' : '▼'}</span>
                                          </div>
                                        </div>
                                        {expandedPlacements.search && (
                                          <div className={`px-10 pb-4 pt-2 flex flex-col gap-3.5 text-[13px] font-medium ${theme === 'dark' ? 'bg-[#0B0F17] text-slate-400' : 'bg-slate-50/50 text-slate-600'}`}>
                                            <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.fb_search} onChange={()=>handleDetailedPlacementChange('fb_search')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Facebook search results</label>
                                            <label className="flex items-center gap-3 cursor-pointer opacity-50"><input type="checkbox" disabled checked={detailedPlacements.ig_search} className="w-4 h-4 rounded border-slate-500 bg-slate-500/20" /> Instagram search results</label>
                                          </div>
                                        )}
                                    </div>

                                    {/* Apps and sites */}
                                    <div>
                                        <div className={`p-3.5 flex justify-between items-center transition-colors ${theme === 'dark' ? 'hover:bg-[#1C2128]' : 'hover:bg-slate-50'}`}>
                                          <div className="flex items-center gap-3">
                                            <input type="checkbox" checked={isGroupChecked('apps')} onChange={(e) => handleGroupToggle('apps', e.target.checked)} className="w-4 h-4 text-blue-600 rounded border-slate-500 cursor-pointer" />
                                            <span className={`font-semibold cursor-pointer select-none ${theme === 'dark' ? 'text-slate-200' : 'text-slate-700'}`} onClick={() => toggleAccordion('apps')}>💻 Apps and sites</span>
                                          </div>
                                          <div className="cursor-pointer px-2" onClick={() => toggleAccordion('apps')}>
                                            <span className="text-slate-500 font-black text-[10px]">{expandedPlacements.apps ? '▲' : '▼'}</span>
                                          </div>
                                        </div>
                                        {expandedPlacements.apps && (
                                          <div className={`px-10 pb-4 pt-2 flex flex-col gap-3.5 text-[13px] font-medium ${theme === 'dark' ? 'bg-[#0B0F17] text-slate-400' : 'bg-slate-50/50 text-slate-600'}`}>
                                            <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.an_native} onChange={()=>handleDetailedPlacementChange('an_native')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Audience Network native, banner and interstitial</label>
                                            <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.an_rewarded} onChange={()=>handleDetailedPlacementChange('an_rewarded')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Audience Network rewarded videos</label>
                                          </div>
                                        )}
                                    </div>

                                  </div>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* --- {lang === 'kh' ? '៣. ការរៀបចំការផ្សាយ' : '3. Ad Setup & Conversations'} Card (រួមបញ្ចូលគ្នា) --- */}
                  <div className={`p-6 rounded-2xl shadow-sm border flex flex-col gap-5 w-full min-w-0 transition-colors ${theme === 'dark' ? 'bg-[#0D1117] border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-800'}`}>
                    <h3 className={`font-bold border-b pb-3 flex items-center gap-2 text-[15px] ${theme === 'dark' ? 'border-slate-700 text-white' : 'border-slate-200 text-slate-800'}`}>
                      <span className={`p-1.5 rounded-xl ${theme === 'dark' ? 'bg-[#1C2128]' : 'bg-slate-100'}`}>🖼️</span> {lang === 'kh' ? '៣. ការរៀបចំការផ្សាយ' : '3. Ad Setup & Conversations'}
                    </h3>

                    <div>
                      <label className={`block text-sm font-semibold mb-1.5 ${theme === 'dark' ? 'text-slate-300' : 'text-slate-600'}`}>{lang === 'kh' ? 'ឈ្មោះការផ្សាយ' : 'Ad Name'}</label>
                      <input type="text" value={adName} onChange={(e) => saveParam("adName", e.target.value, setAdName)} className={`w-full border rounded-xl p-3 outline-none focus:border-blue-500 font-semibold ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'}`} placeholder="New Engagement Ad" />
                    </div>

                    {/* 🌟 Custom Dropdown ទំនើបបង្ហាញទាំង Logo Page និងឈ្មោះ */}
                    <div className="relative">
                      <div 
                        onClick={() => setIsPageMenuOpen(!isPageMenuOpen)}
                        className={`p-3 flex justify-between items-center cursor-pointer border rounded-xl transition ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900'}`}
                      >
                        <div className="flex items-center gap-3 flex-1 min-w-0 pr-2">
                          {/* ឆែករកមើល Logo ពី pages ឬ facebookPages */}
                          {(() => {
                            const currentSelectedPage = pages.find(p => p.id === selectedPage) || facebookPages.find(p => p.id === selectedPage);
                            return currentSelectedPage?.picture?.data?.url ? (
                              <img loading="lazy" decoding="async" src={currentSelectedPage.picture.data.url} className="w-7 h-7 rounded-full object-cover shrink-0 border" alt="Page Logo" />
                            ) : (
                              <div className="w-7 h-7 bg-blue-600 text-white rounded-full flex items-center justify-center text-xs font-bold shrink-0">f</div>
                            );
                          })()}
                          
                          <span className="font-bold text-sm truncate block flex-1 min-w-0">
                            {selectedPage ? (pages.find(p => p.id === selectedPage)?.name || facebookPages.find(p => p.id === selectedPage)?.name || "Selected Page") : "Select a Page..."}
                          </span>
                        </div>
                        <span className="text-xs text-blue-500 shrink-0 font-bold">▼</span>
                      </div>

                      {/* Menu List ធ្លាក់ចុះ */}
                      {isPageMenuOpen && (
                        <>
                          <div className="fixed inset-0 z-40" onClick={() => setIsPageMenuOpen(false)}></div>
                          <div className={`absolute top-[110%] left-0 w-full border rounded-xl shadow-2xl z-50 max-h-60 overflow-y-auto p-1.5 flex flex-col gap-1 ${theme === 'dark' ? 'bg-[#0D1117] border-slate-700 text-white' : 'bg-white border-slate-300'}`}>
                            {pages && pages.length > 0 ? (
                              pages.map((page: any) => (
                                <div 
                                  key={page.id} 
                                  onClick={() => {
                                    setSelectedPage(page.id);
                                    localStorage.setItem("selectedPage", page.id);
                                    setFbPageName(page.name);
                                    localStorage.setItem("fbPageName", page.name);
                                    setIsPageMenuOpen(false);
                                  }}
                                  className={`p-2.5 rounded-lg flex items-center gap-3 cursor-pointer transition ${selectedPage === page.id ? 'bg-blue-600 text-white font-bold' : (theme === 'dark' ? 'hover:bg-[#1C2128]' : 'hover:bg-slate-100')}`}
                                >
                                  {page.picture?.data?.url ? (
                                    <img loading="lazy" decoding="async" src={page.picture.data.url} className="w-7 h-7 rounded-full object-cover shrink-0 border border-slate-200" alt="Page Logo" />
                                  ) : (
                                    <div className="w-7 h-7 bg-[#1877F2] text-white rounded-full flex items-center justify-center text-xs font-bold shrink-0">f</div>
                                  )}
                                  <span className="text-sm truncate">{page.name}</span>
                                </div>
                              ))
                            ) : facebookPages && facebookPages.length > 0 ? (
                              facebookPages.map((page: any) => (
                                <div 
                                  key={page.id} 
                                  onClick={() => {
                                    setSelectedPage(page.id);
                                    localStorage.setItem("selectedPage", page.id);
                                    setFbPageName(page.name);
                                    localStorage.setItem("fbPageName", page.name);
                                    setIsPageMenuOpen(false);
                                  }}
                                  className={`p-2.5 rounded-lg flex items-center gap-3 cursor-pointer transition ${selectedPage === page.id ? 'bg-blue-600 text-white font-bold' : (theme === 'dark' ? 'hover:bg-[#1C2128]' : 'hover:bg-slate-100')}`}
                                >
                                  {page.picture?.data?.url ? (
                                    <img loading="lazy" decoding="async" src={page.picture.data.url} className="w-8 h-8 rounded-full object-cover shrink-0 border" alt="Logo" />
                                  ) : (
                                    <div className="w-8 h-8 bg-blue-600 text-white rounded-full flex items-center justify-center text-xs font-bold shrink-0">f</div>
                                  )}
                                  <span className="text-sm truncate">{page.name}</span>
                                </div>
                              ))
                            ) : (
                              <div className="p-3 text-xs text-slate-400 text-center">គ្មាន Page ត្រូវបង្ហាញទេ (សូម Connect Facebook)</div>
                            )}
                          </div>
                        </>
                      )}
                    </div>

                    <div>
                      <label className={`block text-sm font-semibold mb-1.5 ${theme === 'dark' ? 'text-slate-300' : 'text-slate-600'}`}>Ad creative</label>
                      <div className={`border rounded-xl overflow-visible shadow-sm relative ${theme === 'dark' ? 'border-slate-700 bg-[#0B0F17]' : 'border-slate-200 bg-white'}`}>
                        <div className="p-4">
                          <div className={`w-full border rounded-xl p-3 flex items-center justify-between mb-4 shadow-sm relative overflow-hidden group ${theme === 'dark' ? 'bg-[#0D1117] border-slate-600' : 'bg-white border-slate-300'}`}>
                            <div className="flex items-center gap-3 flex-1 min-w-0 pr-2">
                              {fetchingPosts ? (
                                <span className="text-slate-500 font-medium text-sm">⏳ កំពុងទាញយក...</span>
                              ) : (
                                <>
                                  {selectedPostData?.full_picture ? (
                                    <img loading="lazy" decoding="async" src={selectedPostData.full_picture} className="w-12 h-12 object-cover rounded-xl shrink-0 border" />
                                  ) : (
                                    <div className="w-12 h-12 rounded-xl shrink-0 flex items-center justify-center text-[10px] border bg-slate-100 text-slate-400">No Img</div>
                                  )}
                                  <div className="flex flex-col min-w-0 flex-1">
                                    <span className={`font-medium text-[13px] line-clamp-2 leading-snug ${theme === 'dark' ? 'text-slate-200' : 'text-slate-700'}`}>
                                      {selectedPostData?.message || (selectedPost ? `Post ID: ${selectedPost}` : "[សូមចុច Select post ជាមុនសិន]")}
                                    </span>
                                  </div>
                                </>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-3 mb-2">
                            <button id="boost-field-post" type="button" onClick={() => { setPostSelectionContext('create'); setIsPostMenuOpen(true); }} className="flex-1 btn-futuristic btn-shimmer rounded-xl py-3 text-sm font-bold flex items-center justify-center gap-2 cursor-pointer shadow-md">
                              <span className="relative z-10 flex items-center gap-2">
                                <span className="text-lg leading-none mb-0.5">📄</span> <span>{lang === 'kh' ? 'ជ្រើសរើសផុស' : 'Select Post'}</span>
                              </span>
                            </button>
                            <button type="button" onClick={() => setIsCreatePostOpen(true)} className={`flex-1 border rounded-xl py-3 text-sm font-bold flex items-center justify-center gap-2 shadow-sm transition-all hover:-translate-y-0.5 active:translate-y-0 cursor-pointer ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-slate-200 hover:bg-[#4E4F50]' : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'}`}>
                              + Create post
                            </button>
                          </div>
                          <span onClick={() => setIsEnterPostIdModalOpen(true)} className="text-[#1877F2] text-[13px] font-semibold cursor-pointer hover:underline inline-block mt-2">Enter post ID</span>
                        </div>
                      </div>
                    </div>

                    {/* Call to Action */}
                    <div>
                      <label className={`block text-[13px] font-bold mb-1.5 flex items-center gap-1 ${theme === 'dark' ? 'text-white' : 'text-slate-800'}`}>Call to action</label>
                      <select id="boost-field-cta" value={normalizeCallToAction(callToAction)} onChange={(e) => saveParam("callToAction", e.target.value, setCallToAction)} className={`w-full border rounded-xl p-3 text-[14px] font-medium outline-none focus:border-[#1877F2] focus:ring-1 focus:ring-[#1877F2] shadow-sm cursor-pointer ${theme === 'dark' ? 'bg-[#0D1117] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-800'}`}>
                        <option value="SEND_MESSAGE">Send message</option>
                        <option value="LEARN_MORE">Learn more</option>
                        <option value="SHOP_NOW">Shop now</option>
                        <option value="NO_BUTTON">No button</option>
                      </select>
                      {(selectedPostData?.attachments?.data?.[0]?.subattachments?.data?.length || 0) > 1 && normalizeCallToAction(callToAction) === 'SEND_MESSAGE' && (
                        <p className={`mt-2 text-[11px] leading-relaxed rounded-lg px-3 py-2 border ${theme === 'dark' ? 'bg-blue-950/30 border-blue-800/60 text-blue-300' : 'bg-blue-50 border-blue-200 text-blue-700'}`}>
                          💡 <strong>ចំណាំសម្រាប់ផុសរូបច្រើនសន្លឹក៖</strong> Facebook មិនអនុញ្ញាតឱ្យកែបន្ថែមប៊ូតុង Send Message លើផុសរូបច្រើនសន្លឹកចាស់ៗដោយផ្ទាល់ទេ — ពេលបងចុច Boost ប្រព័ន្ធនឹងបម្លែងរូបភាពទាំងអស់ជា Ad Creative មានប៊ូតុង Send Message ដោយស្វ័យប្រវត្តិ (ឬបងអាចប្រើ + Create post ថ្មីក៏បាន)។
                        </p>
                      )}
                    </div>

                    {/* ============================================== */}
                    {/* 🌟 ផ្នែក Conversation (ស្ថិតក្នុងទម្រង់ Dropdown ទំនើប) */}
                    {/* ============================================== */}
                    <div className={`rounded-2xl border shadow-sm overflow-hidden mb-6 transition-colors ${theme === 'dark' ? 'bg-[#0D1117] border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-800'}`}>
                      
                      {/* Header សម្រាប់ចុចបើក/បិទ */}
                      <div 
                        onClick={() => setShowConversationSection(!showConversationSection)}
                        className={`p-4 flex justify-between items-center cursor-pointer select-none transition-colors ${theme === 'dark' ? 'bg-[#1C2128] hover:bg-[#4E4F50]' : 'bg-slate-100 hover:bg-slate-200'}`}
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="text-xl">💬</span>
                          <div>
                            <h3 className="font-bold text-[14px]">Conversations</h3>
                            <p className="text-xs text-slate-400">Create the messaging experience people see after they tap on your ad.</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-blue-600">
                            {showConversationSection ? "▲ លាក់ការកំណត់" : "▼ បើកទម្លាក់មើល"}
                          </span>
                        </div>
                      </div>

                      {/* មាតិកាខាងក្នុង (លាក់/បង្ហាញ អាស្រ័យលើ State) */}
                      {showConversationSection && (
                        <div className="p-5 border-t border-slate-200 dark:border-slate-700 animate-in fade-in duration-200 space-y-4">
                          
                          <div className="flex gap-2 mb-4 flex-wrap">
                            <button type="button" onClick={() => setTemplateTab("suggested")} className={`px-4 py-2 rounded-xl text-[13px] font-bold transition cursor-pointer ${templateTab === "suggested" ? (theme === 'dark' ? 'bg-blue-900/50 text-blue-400' : 'bg-blue-50 text-[#1877F2]') : (theme === 'dark' ? 'text-slate-400 hover:bg-[#1C2128]' : 'text-slate-600 hover:bg-slate-100')}`}>
                              {lang === 'kh' ? 'គំរូណែនាំ (Suggested)' : 'Suggested template'}
                            </button>
                            <button type="button" onClick={() => setTemplateTab("saved")} className={`px-4 py-2 rounded-xl text-[13px] font-bold transition cursor-pointer flex items-center gap-1.5 ${templateTab === "saved" ? (theme === 'dark' ? 'bg-blue-900/50 text-blue-400' : 'bg-blue-50 text-[#1877F2]') : (theme === 'dark' ? 'text-slate-400 hover:bg-[#1C2128]' : 'text-slate-600 hover:bg-slate-100')}`}>
                              <span>{lang === 'kh' ? 'គំរូបានរក្សាទុក (Saved)' : 'Saved templates'}</span>
                              <span className={`px-1.5 py-0.5 rounded-full text-[11px] font-bold ${templateTab === 'saved' ? 'bg-[#1877F2] text-white' : (theme === 'dark' ? 'bg-slate-700 text-slate-300' : 'bg-slate-200 text-slate-600')}`}>
                                {savedMsgTemplates.length}
                              </span>
                            </button>
                          </div>

                          {templateTab === "suggested" ? (
                            <div className={`border rounded-xl p-5 mb-4 shadow-sm min-w-0 ${theme === 'dark' ? 'bg-[#0B0F17] border-slate-700' : 'bg-slate-50 border-slate-200'}`}>
                              <div className={`font-bold text-sm mb-1.5 ${theme === 'dark' ? 'text-slate-200' : 'text-slate-800'}`}>Greeting</div>
                              <div className={`text-[13px] mb-4 break-words whitespace-normal ${theme === 'dark' ? 'text-slate-400' : 'text-slate-700'}`}>{msgGreeting}</div>

                              <div className={`font-bold text-sm mb-1.5 ${theme === 'dark' ? 'text-slate-200' : 'text-slate-800'}`}>Questions and responses</div>
                              <div className={`text-[13px] flex flex-col gap-1.5 mb-2 break-words whitespace-normal ${theme === 'dark' ? 'text-slate-400' : 'text-slate-700'}`}>
                                {msgQuestions.filter(q => q.q.trim() !== "").map((item, idx) => (
                                  <div key={idx}>{idx + 1}. {item.q}</div>
                                ))}
                              </div>
                            </div>
                          ) : (
                            <div className={`border rounded-xl p-4 mb-4 shadow-sm min-w-0 space-y-2.5 ${theme === 'dark' ? 'bg-[#0B0F17] border-slate-700' : 'bg-slate-50 border-slate-200'}`}>
                              {savedMsgTemplates.length === 0 ? (
                                <div className={`text-center py-6 text-[13px] ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>
                                  {lang === 'kh'
                                    ? 'មិនទាន់មានគំរូរក្សាទុកទេ — ចុច "+ Create template" ដើម្បីបង្កើតថ្មី។'
                                    : 'No saved templates yet — click "+ Create template" to create one.'}
                                </div>
                              ) : (
                                savedMsgTemplates.map((tpl) => (
                                  <div
                                    key={tpl.id}
                                    className={`p-3 rounded-xl border flex flex-col gap-2 ${
                                      editingTemplateId === tpl.id
                                        ? (theme === 'dark' ? 'border-blue-500 bg-blue-950/20' : 'border-[#1877F2] bg-blue-50/60')
                                        : (theme === 'dark' ? 'border-slate-700 bg-[#1C2128]' : 'border-slate-200 bg-white')
                                    }`}
                                  >
                                    <div className="flex items-start justify-between gap-2">
                                      <div className="min-w-0">
                                        <div className={`font-bold text-[13px] truncate ${theme === 'dark' ? 'text-white' : 'text-slate-800'}`}>
                                          {tpl.name}
                                          {tpl.creativeId && (
                                            <span className="ml-2 text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                                              FB Synced
                                            </span>
                                          )}
                                        </div>
                                        <div className={`text-[12px] truncate ${theme === 'dark' ? 'text-slate-400' : 'text-slate-600'}`}>
                                          {tpl.greeting}
                                        </div>
                                        <div className={`text-[11px] mt-0.5 ${theme === 'dark' ? 'text-slate-500' : 'text-slate-400'}`}>
                                          {tpl.questions.filter((q) => q.q.trim() !== "").length} {lang === 'kh' ? 'សំណួរ' : 'questions'}
                                        </div>
                                      </div>
                                      <div className="flex items-center gap-1.5 shrink-0">
                                        <button
                                          type="button"
                                          onClick={() => handleApplySavedTemplate(tpl)}
                                          className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-[#1877F2] hover:bg-[#166FE5] text-white cursor-pointer transition"
                                        >
                                          {lang === 'kh' ? 'ប្រើ' : 'Use'}
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            handleApplySavedTemplate(tpl);
                                            setIsEditingConversations(true);
                                          }}
                                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer transition border ${theme === 'dark' ? 'border-slate-600 text-slate-200 hover:bg-slate-700' : 'border-slate-300 text-slate-700 hover:bg-slate-100'}`}
                                        >
                                          ✎
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleDeleteSavedTemplate(tpl.id)}
                                          className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-rose-50 hover:bg-rose-100 text-rose-600 dark:bg-rose-950/40 dark:hover:bg-rose-900/50 dark:text-rose-300 cursor-pointer transition"
                                        >
                                          🗑
                                        </button>
                                      </div>
                                    </div>
                                  </div>
                                ))
                              )}
                            </div>
                          )}

                          <div className="flex gap-3 flex-wrap">
                            <button type="button" onClick={() => setIsEditingConversations(true)} className={`border rounded-xl px-5 py-2.5 text-sm font-semibold shadow-sm flex items-center gap-2 transition cursor-pointer ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-slate-200 hover:bg-[#4E4F50]' : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'}`}>
                              <span>✎</span> {lang === 'kh' ? 'កែប្រែ (Edit)' : 'Edit'}
                            </button>
                            <button type="button" onClick={handleOpenCreateTemplate} className={`border rounded-xl px-5 py-2.5 text-sm font-semibold shadow-sm flex items-center gap-2 transition cursor-pointer ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-slate-200 hover:bg-[#4E4F50]' : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'}`}>
                              <span>+</span> {lang === 'kh' ? 'បង្កើតគំរូថ្មី (Create template)' : 'Create template'}
                            </button>
                          </div>

                        </div>
                      )}

                    </div>
                  </div>
                  

                </div>

                {/* ========================================== */}
                {/* 🌟 ផ្នែកខាងស្តាំ (Right Column): យក 5 ផ្នែក */}
                {/* ========================================== */}
                <div className="xl:col-span-5 w-full sticky top-20 shrink-0 flex flex-col gap-6">
                  
                  {/* Campaign Score (Dynamic Bilingual Checklist) */}
                  {(() => {
                    const budgetNum = Number(budget);
                    const durationNum = Number(duration);
                    const minAgeNum = Number(ageMin);
                    const maxAgeNum = Number(ageMax);
                    const isLifetimeValid =
                      budgetType !== "LIFETIME" ||
                      (useCustomScheduleDates
                        ? Boolean(customStartDateTime && customEndDateTime)
                        : Number.isFinite(durationNum) && durationNum >= 1);
                    const hasAdAccount = Boolean(String(selectedAdAccount || "").trim());
                    const hasPage = Boolean(String(selectedPage || "").trim());
                    const hasPost = Boolean(String(selectedPost || "").trim());
                    const hasCampaignName = String(campaignName || "").trim().length >= 3;
                    const hasValidBudget = Number.isFinite(budgetNum) && budgetNum >= 1 && isLifetimeValid;
                    const hasLocation = String(location || "").trim().length > 0;
                    const hasValidAge =
                      Number.isFinite(minAgeNum) &&
                      Number.isFinite(maxAgeNum) &&
                      minAgeNum >= 13 &&
                      maxAgeNum <= 65 &&
                      minAgeNum <= maxAgeNum;
                    const hasTargeting = String(targeting || "").trim().length > 0;
                    const normalizedCta = normalizeCallToAction(callToAction);
                    const hasCtaAndMsg =
                      conversionLocation === "MESSAGES"
                        ? normalizedCta !== "NO_BUTTON" && String(msgGreeting || "").trim().length > 0
                        : Boolean(normalizedCta);
                    const hasPlacement = Boolean(String(placementType || "").trim());

                    const scoreChecks = [
                      {
                        key: "account_page",
                        ok: hasAdAccount && hasPage,
                        points: 15,
                        kh: "ភ្ជាប់ Ad Account និង Page",
                        en: "Ad Account & Page selected",
                        hintKh: !hasAdAccount ? "សូមជ្រើសរើស Ad Account" : "សូមជ្រើសរើស Facebook Page",
                        hintEn: !hasAdAccount ? "Please select an Ad Account" : "Please select a Facebook Page",
                      },
                      {
                        key: "post",
                        ok: hasPost,
                        points: 20,
                        kh: "ជ្រើសរើស Post សម្រាប់ Boost",
                        en: "Select a post to boost",
                        hintKh: "សូមជ្រើសរើស Post ឬបញ្ចូល Post ID",
                        hintEn: "Select a post or enter a Post ID",
                      },
                      {
                        key: "campaign_name",
                        ok: hasCampaignName,
                        points: 10,
                        kh: "ឈ្មោះយុទ្ធនាការ",
                        en: "Campaign name",
                        hintKh: "សូមបញ្ចូលឈ្មោះយុទ្ធនាការយ៉ាងតិច 3 តួ",
                        hintEn: "Enter at least 3 characters",
                      },
                      {
                        key: "budget",
                        ok: hasValidBudget,
                        points: 15,
                        kh: "ទឹកលុយ និងរយៈពេល",
                        en: "Budget & duration",
                        hintKh:
                          budgetType === "LIFETIME" && !isLifetimeValid
                            ? "សូមកំណត់ចំនួនថ្ងៃ ឬកាលបរិច្ឆេទចាប់ផ្តើម/បញ្ចប់"
                            : "សូមដាក់ទឹកប្រាក់យ៉ាងតិច $1",
                        hintEn:
                          budgetType === "LIFETIME" && !isLifetimeValid
                            ? "Set duration days or custom start/end dates"
                            : "Set budget to at least $1",
                      },
                      {
                        key: "location",
                        ok: hasLocation,
                        points: 10,
                        kh: "ទីតាំងគោលដៅ",
                        en: "Target location",
                        hintKh: "សូមជ្រើសរើសទីតាំងអតិថិជន",
                        hintEn: "Please select a target location",
                      },
                      {
                        key: "age",
                        ok: hasValidAge,
                        points: 5,
                        kh: "ជួរអាយុ (13–65)",
                        en: "Age range (13–65)",
                        hintKh: "សូមកំណត់អាយុចាប់ពី 13 ដល់ 65 ឱ្យត្រឹមត្រូវ",
                        hintEn: "Set a valid age range between 13 and 65",
                      },
                      {
                        key: "targeting",
                        ok: hasTargeting,
                        points: 10,
                        kh: "ចំណាប់អារម្មណ៍ (Interests)",
                        en: "Detailed targeting (Interests)",
                        hintKh: "សូមវាយឬប្រើ AI Pro - Fill ដើម្បីបំពេញ Interests",
                        hintEn: "Add keywords or click AI Pro - Fill",
                      },
                      {
                        key: "cta_msg",
                        ok: hasCtaAndMsg,
                        points: 10,
                        kh: "ប៊ូតុង CTA និងសារស្វាគមន៍",
                        en: "CTA button & greeting message",
                        hintKh: "សូមជ្រើសរើសប៊ូតុង CTA និងបំពេញសារស្វាគមន៍",
                        hintEn: "Select a CTA button and enter a greeting message",
                      },
                      {
                        key: "placement",
                        ok: hasPlacement,
                        points: 5,
                        kh: "ទីតាំងបង្ហាញ (Placement)",
                        en: "Placement setting",
                        hintKh: "សូមជ្រើសរើស Placement",
                        hintEn: "Please select a placement setting",
                      },
                    ];

                    const totalScore = scoreChecks.reduce((sum, item) => sum + (item.ok ? item.points : 0), 0);
                    const missingChecks = scoreChecks.filter((item) => !item.ok);
                    const isComplete = totalScore === 100;
                    const isMedium = totalScore >= 70 && totalScore < 100;

                    const ringColor = isComplete
                      ? "border-[#31A24C]"
                      : isMedium
                      ? "border-amber-500"
                      : "border-rose-500";
                    const cardTone = isComplete
                      ? theme === "dark"
                        ? "bg-emerald-950/30 border-emerald-700"
                        : "bg-emerald-50/80 border-emerald-400"
                      : isMedium
                      ? theme === "dark"
                        ? "bg-amber-950/25 border-amber-700"
                        : "bg-amber-50/90 border-amber-400"
                      : theme === "dark"
                      ? "bg-rose-950/25 border-rose-700"
                      : "bg-rose-50/90 border-rose-400";
                    const barColor = isComplete
                      ? "bg-[#31A24C]"
                      : isMedium
                      ? "bg-amber-500"
                      : "bg-rose-500";

                    const jumpToMissingField = (key: string) => {
                      const targetMap: Record<string, string> = {
                        account_page: "boost-field-campaign-name",
                        post: "boost-field-post",
                        campaign_name: "boost-field-campaign-name",
                        budget: "boost-field-budget",
                        location: "boost-field-location",
                        age: "boost-field-age",
                        targeting: "boost-field-targeting",
                        cta_msg: "boost-field-cta",
                        placement: "boost-field-placement",
                      };

                      if (key === "placement") setShowPlacementsSection(true);
                      if (key === "cta_msg" && conversionLocation === "MESSAGES") setShowConversationSection(true);

                      const targetId = targetMap[key];
                      if (!targetId) return;

                      window.setTimeout(() => {
                        const el = document.getElementById(targetId);
                        if (!el) return;
                        el.scrollIntoView({ behavior: "smooth", block: "center" });
                        if (typeof (el as HTMLElement).focus === "function") {
                          try {
                            (el as HTMLElement).focus({ preventScroll: true });
                          } catch {}
                        }
                        el.classList.add("ring-4", "ring-[#1877F2]/50", "transition-shadow");
                        window.setTimeout(() => {
                          el.classList.remove("ring-4", "ring-[#1877F2]/50");
                        }, 1600);
                      }, 80);
                    };

                    return (
                      <div className={`border rounded-2xl w-full shadow-sm overflow-hidden transition-colors ${cardTone}`}>
                        <div className="w-full p-4 flex items-center gap-3 text-left">
                          <div className={`w-11 h-11 shrink-0 rounded-full bg-white border-[3px] ${ringColor} flex items-center justify-center text-[13px] font-extrabold text-[#050505] shadow-sm`}>
                            {totalScore}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className={`font-bold text-[14px] flex items-center gap-1.5 ${theme === "dark" ? "text-white" : "text-[#050505]"}`}>
                              <span>{lang === "kh" ? "ពិន្ទុយុទ្ធនាការ (Campaign Score)" : "Campaign Score"}</span>
                            </div>
                            <div className={`text-[12px] leading-snug ${theme === "dark" ? "text-slate-300" : "text-[#4B4F56]"}`}>
                              {isComplete
                                ? lang === "kh"
                                  ? "ល្អឥតខ្ចោះ! បងបានបំពេញគ្រប់លក្ខខណ្ឌ 100% ហើយ។"
                                  : "You're using our recommended setup (100% complete)."
                                : lang === "kh"
                                ? `ចុចលើចំណុចខាងក្រោមដើម្បីទៅបំពេញឱ្យដល់ 100%`
                                : `Click any missing item below to jump right to it`}
                            </div>
                          </div>
                        </div>

                        {/* Progress Bar */}
                        <div className="px-4 pb-3">
                          <div className={`w-full h-1.5 rounded-full overflow-hidden ${theme === "dark" ? "bg-slate-700" : "bg-white/90"}`}>
                            <div className={`h-full rounded-full transition-all duration-300 ${barColor}`} style={{ width: `${totalScore}%` }} />
                          </div>
                        </div>

                        {/* Only show missing items (no point numbers, click to scroll & focus) */}
                        {!isComplete && (
                          <div className={`border-t px-3 py-2.5 flex flex-col gap-1.5 text-[12px] ${theme === "dark" ? "border-white/10 bg-[#0D1117]/60" : "border-black/5 bg-white/75"}`}>
                            {missingChecks.map((item) => (
                              <button
                                key={item.key}
                                type="button"
                                onClick={() => jumpToMissingField(item.key)}
                                className={`w-full text-left flex items-start gap-2 rounded-xl px-2.5 py-2 cursor-pointer transition group ${
                                  theme === "dark"
                                    ? "hover:bg-white/10"
                                    : "hover:bg-amber-100/70"
                                }`}
                              >
                                <span className="shrink-0 mt-0.5">⚠️</span>
                                <div className="min-w-0 flex-1">
                                  <div className={`font-semibold leading-snug group-hover:underline ${theme === "dark" ? "text-white" : "text-slate-800"}`}>
                                    {lang === "kh" ? item.kh : item.en}
                                    <span className={`ml-1 font-normal text-[11px] ${theme === "dark" ? "text-slate-400" : "text-slate-500"}`}>
                                      ({lang === "kh" ? item.en : item.kh})
                                    </span>
                                  </div>
                                  <div className={`text-[11px] ${theme === "dark" ? "text-amber-300/90" : "text-amber-700"}`}>
                                    {lang === "kh" ? item.hintKh : item.hintEn}
                                  </div>
                                </div>
                                <span className={`shrink-0 self-center text-[12px] opacity-60 group-hover:opacity-100 group-hover:translate-x-0.5 transition ${theme === "dark" ? "text-slate-200" : "text-slate-700"}`}>
                                  →
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {/* Ad Preview Area */}
                  <div className={`rounded-2xl border overflow-hidden shadow-sm flex flex-col w-full ${theme === 'dark' ? 'bg-[#0B0F17] border-slate-700' : 'bg-[#F0F2F5] border-gray-300'}`}>
                    <div className={`border-b ${theme === 'dark' ? 'bg-[#0D1117] border-slate-700' : 'bg-white border-gray-200'}`}>
                      <div className={`flex justify-between items-center p-3 border-b ${theme === 'dark' ? 'border-slate-700' : 'border-gray-100'}`}>
                        <div className="flex items-center gap-2">
                          <div className="w-9 h-5 bg-[#1877F2] rounded-full relative cursor-pointer"><div className="w-4 h-4 bg-white rounded-full absolute right-0.5 top-0.5 shadow"></div></div>
                          <span className={`font-semibold text-[14px] ${theme === 'dark' ? 'text-white' : 'text-[#050505]'}`}>Ad preview</span>
                        </div>
                        <div className={`flex rounded-xl p-0.5 border ${theme === 'dark' ? 'bg-[#0B0F17] border-slate-700' : 'bg-[#F5F6F8] border-gray-200'}`}>
                          <button type="button" className={`px-3 py-1 rounded-lg shadow-sm text-[12px] font-semibold text-[#1877F2] ${theme === 'dark' ? 'bg-[#1C2128]' : 'bg-white'}`}>Ad</button>
                          <button type="button" className={`px-3 py-1 text-[12px] font-semibold ${theme === 'dark' ? 'text-slate-400' : 'text-[#65676B]'}`}>Destination</button>
                        </div>
                      </div>
                      
                      {/* Real Placement Switcher */}
                      <div className={`flex items-center justify-between p-2.5 overflow-x-auto min-w-0 ${theme === 'dark' ? 'bg-[#0D1117]' : 'bg-white'}`}>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button type="button" className={`w-8 h-8 rounded-xl flex items-center justify-center border border-transparent ${theme === 'dark' ? 'text-slate-400 hover:bg-[#1C2128]' : 'text-[#65676B] hover:bg-gray-100'}`}>💻</button>
                          <button type="button" className={`w-12 h-8 rounded-xl flex items-center justify-center gap-1 text-[10px] border border-transparent ${theme === 'dark' ? 'text-slate-400 hover:bg-[#1C2128]' : 'text-[#65676B] hover:bg-gray-100'}`}>📱 ▼</button>
                          <div className={`h-4 w-px mx-2 ${theme === 'dark' ? 'bg-slate-600' : 'bg-gray-300'}`}></div>
                          
                          <div className="relative group">
                            <select value={previewMode} onChange={(e) => setPreviewMode(e.target.value)} className={`appearance-none border rounded-xl px-3 py-1.5 pr-8 text-[12px] font-bold outline-none cursor-pointer transition shadow-sm ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-slate-200' : 'bg-slate-50 border-slate-300 text-slate-700'}`}>
                                <option value="fb_feed">Facebook Feed</option>
                                <option value="ig_feed">Instagram Feed</option>
                                <option value="stories">Stories & Reels</option>
                                <option value="marketplace">Marketplace</option>
                            </select>
                            <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2 text-slate-500 text-xs">▼</div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button type="button" className={`w-8 h-8 rounded-xl flex items-center justify-center text-[14px] ${theme === 'dark' ? 'text-slate-400 hover:bg-[#1C2128]' : 'text-[#65676B] hover:bg-gray-100'}`}>⤢</button>
                          <button type="button" className={`w-8 h-8 rounded-xl flex items-center justify-center text-[14px] ${theme === 'dark' ? 'text-slate-400 hover:bg-[#1C2128]' : 'text-[#65676B] hover:bg-gray-100'}`}>➦ ▼</button>
                        </div>
                      </div>
                    </div>

                    <div className={`p-4 flex gap-4 overflow-x-auto items-start min-h-[450px] justify-center ${theme === 'dark' ? 'bg-[#0B0F17]' : 'bg-[#F0F2F5]'}`}>
                      {selectedPostData ? (
                        <>
                          {/* FB Feed Card */}
                          {previewMode === "fb_feed" && (
                            <div className={`w-[280px] shrink-0 rounded-2xl shadow border overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-200 mx-auto ${theme === 'dark' ? 'bg-[#0D1117] border-slate-700' : 'bg-white border-gray-200'}`}>
                              <div className="p-3.5 flex justify-between items-start">
                                <div className="flex items-center gap-2.5">
                                  {selectedPageData?.picture?.data?.url ? <img loading="lazy" decoding="async" src={selectedPageData.picture.data.url} className={`w-9 h-9 rounded-full object-cover border ${theme === 'dark' ? 'border-slate-600' : 'border-gray-100'}`} /> : <div className="w-9 h-9 bg-gray-400 rounded-full"></div>}
                                  <div>
                                    <div className={`font-bold text-[13px] leading-tight ${theme === 'dark' ? 'text-white' : 'text-[#050505]'}`}>{selectedPageData?.name || "Page Name"}</div>
                                    <div className={`text-[11px] flex items-center gap-1 ${theme === 'dark' ? 'text-slate-400' : 'text-[#65676B]'}`}>Sponsored <span className="text-[5px]">●</span> 🌎</div>
                                  </div>
                                </div>
                                <span className={`tracking-widest text-[16px] -mt-2 ${theme === 'dark' ? 'text-slate-400' : 'text-[#65676B]'}`}>...</span>
                              </div>
                              <div className={`px-3.5 pb-2 text-[13px] break-words whitespace-normal line-clamp-3 ${theme === 'dark' ? 'text-slate-300' : 'text-[#050505]'}`}>
                                {selectedPostData?.message || ""}
                              </div>
                              
                              {selectedPostData?.attachments?.data?.[0]?.subattachments?.data ? (
                                <div className={`grid grid-cols-2 gap-0.5 w-full max-h-[280px] overflow-hidden relative ${theme === 'dark' ? 'bg-slate-800' : 'bg-gray-200'}`}>
                                  {selectedPostData.attachments.data[0].subattachments.data.slice(0, 3).map((sub: any, idx: number) => (
                                    <img loading="lazy" decoding="async" key={idx} src={sub.media?.image?.src || selectedPostData.full_picture} className="w-full h-[135px] object-cover" alt="Ad sub" />
                                  ))}
                                  {selectedPostData.attachments.data[0].subattachments.data.length > 3 ? (
                                    <div className="relative w-full h-[135px]">
                                      <img loading="lazy" decoding="async" src={selectedPostData.attachments.data[0].subattachments.data[3].media?.image?.src || selectedPostData.full_picture} className="w-full h-full object-cover brightness-75" alt="Ad extra" />
                                      <div className="absolute inset-0 flex items-center justify-center bg-black/40 text-white font-bold text-xl">
                                        +{selectedPostData.attachments.data[0].subattachments.data.length - 3}
                                      </div>
                                    </div>
                                  ) : (
                                    selectedPostData.attachments.data[0].subattachments.data[2] && (
                                      <img loading="lazy" decoding="async" src={selectedPostData.attachments.data[0].subattachments.data[2].media?.image?.src} className="w-full h-[135px] object-cover" alt="Ad 3" />
                                    )
                                  )}
                                </div>
                              ) : selectedPostData?.full_picture ? (
                                <img loading="lazy" decoding="async" src={selectedPostData.full_picture} className="w-full object-cover max-h-[300px]" alt="Ad single" />
                              ) : (
                                <div className={`w-full h-[200px] flex items-center justify-center text-xs ${theme === 'dark' ? 'bg-[#0B0F17] text-slate-500' : 'bg-gray-100 text-gray-400'}`}>No Image</div>
                              )}

                              {normalizeCallToAction(callToAction) !== 'NO_BUTTON' && (
                                <div className={`px-3.5 py-2.5 flex justify-between items-center ${theme === 'dark' ? 'bg-[#1C2128]' : 'bg-[#F0F2F5]'}`}>
                                  <div className="flex flex-col">
                                      <span className={`text-[10px] uppercase font-semibold ${theme === 'dark' ? 'text-slate-400' : 'text-[#65676B]'}`}>
                                        {normalizeCallToAction(callToAction) === 'SEND_MESSAGE' ? 'CHAT IN MESSENGER' : 'FACEBOOK PAGE'}
                                      </span>
                                      <span className={`font-bold text-[14px] ${theme === 'dark' ? 'text-white' : 'text-[#050505]'}`}>
                                        {normalizeCallToAction(callToAction) === 'SEND_MESSAGE' ? 'Send message' : normalizeCallToAction(callToAction) === 'LEARN_MORE' ? 'Learn more' : 'Shop now'}
                                      </span>
                                  </div>
                                  <button type="button" className={`px-3.5 py-1.5 rounded-xl text-[13px] font-bold ${theme === 'dark' ? 'bg-[#4E4F50] text-white' : 'bg-[#E4E6EB] text-[#050505]'}`}>
                                    {normalizeCallToAction(callToAction) === 'SEND_MESSAGE' ? 'Send' : normalizeCallToAction(callToAction) === 'SHOP_NOW' ? 'Shop' : 'More'}
                                  </button>
                                </div>
                              )}

                              <div className={`px-3.5 py-2.5 flex justify-between text-[12px] border-t ${theme === 'dark' ? 'bg-[#0D1117] border-slate-700 text-slate-400' : 'bg-white border-gray-200 text-[#65676B]'}`}>
                                <div className="flex gap-4 font-semibold">
                                  <span className="cursor-pointer hover:text-blue-500 transition">👍 {selectedPostData?.likesCount > 0 ? selectedPostData.likesCount : 'Like'}</span>
                                  <span className="cursor-pointer hover:text-blue-500 transition">💬 {selectedPostData?.commentsCount > 0 ? selectedPostData.commentsCount : 'Comment'}</span>
                                  <span className="cursor-pointer hover:text-blue-500 transition">⤴️ {selectedPostData?.sharesCount > 0 ? selectedPostData.sharesCount : 'Share'}</span>
                                </div>
                              </div>
                            </div>
                          )}

                          {/* IG Feed Card */}
                          {previewMode === "ig_feed" && (
                            <div className={`w-[280px] shrink-0 rounded-2xl shadow border overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-200 mx-auto ${theme === 'dark' ? 'bg-[#000000] border-slate-800' : 'bg-white border-gray-200'}`}>
                              <div className={`p-3.5 flex justify-between items-center border-b ${theme === 'dark' ? 'border-slate-800' : 'border-gray-100'}`}>
                                <div className="flex items-center gap-2.5">
                                  {selectedPageData?.picture?.data?.url ? <img loading="lazy" decoding="async" src={selectedPageData.picture.data.url} className="w-7 h-7 rounded-full object-cover" /> : <div className="w-7 h-7 bg-gray-400 rounded-full"></div>}
                                  <span className={`font-bold text-[12px] ${theme === 'dark' ? 'text-white' : 'text-[#262626]'}`}>{selectedPageData?.name || "Page Name"}</span>
                                </div>
                                <span className={`text-[16px] font-bold ${theme === 'dark' ? 'text-white' : 'text-[#262626]'}`}>⋮</span>
                              </div>
                              {selectedPostData?.full_picture ? (
                                <img loading="lazy" decoding="async" src={selectedPostData.full_picture} className="w-full aspect-square object-cover" alt="Ad" />
                              ) : (
                                <div className={`w-full aspect-square flex items-center justify-center text-xs ${theme === 'dark' ? 'bg-[#0B0F17] text-slate-500' : 'bg-gray-100 text-slate-400'}`}>No Image</div>
                              )}
                              <div className={`px-3.5 py-2.5 flex justify-between items-center border-y ${theme === 'dark' ? 'bg-[#121212] border-slate-800' : 'bg-[#F0F2F5] border-gray-200'}`}>
                                <span className={`font-bold text-[13px] flex items-center gap-1 ${theme === 'dark' ? 'text-white' : 'text-[#050505]'}`}>💬 Chat in Messenger</span>
                                <span className="text-[#1877F2] text-[14px] font-bold">›</span>
                              </div>
                              <div className={`p-3.5 ${theme === 'dark' ? 'bg-[#000000]' : 'bg-white'}`}>
                                <div className={`flex gap-3 text-[18px] mb-1 ${theme === 'dark' ? 'text-white' : 'text-black'}`}><span className="cursor-pointer">♡</span><span className="cursor-pointer">🗨</span><span className="cursor-pointer">↗</span></div>
                                <div className={`text-[12px] line-clamp-2 mt-1 break-words whitespace-normal ${theme === 'dark' ? 'text-slate-300' : 'text-[#262626]'}`}><span className="font-bold">{selectedPageData?.name || "Page"}</span> {selectedPostData?.message}</div>
                              </div>
                            </div>
                          )}

                          {/* Stories & Reels Card */}
                          {previewMode === "stories" && (
                            <div className="w-[240px] h-[426px] shrink-0 bg-black rounded-2xl shadow-lg border border-slate-700 overflow-hidden flex flex-col relative animate-in fade-in zoom-in-95 duration-200 mx-auto">
                                {selectedPostData?.full_picture ? (
                                  <img loading="lazy" decoding="async" src={selectedPostData.full_picture} className="absolute inset-0 w-full h-full object-cover opacity-85" alt="Ad" />
                                ) : (
                                  <div className="absolute inset-0 w-full h-full bg-slate-800 flex items-center justify-center text-slate-500 text-xs">No Image</div>
                                )}
                                <div className="absolute top-0 left-0 right-0 p-3.5 flex items-center gap-2.5 bg-gradient-to-b from-black/60 to-transparent">
                                  {selectedPageData?.picture?.data?.url ? <img loading="lazy" decoding="async" src={selectedPageData.picture.data.url} className="w-8 h-8 rounded-full object-cover border border-white/50" /> : <div className="w-8 h-8 bg-gray-400 rounded-full border border-white/50"></div>}
                                  <div className="text-white">
                                      <div className="font-bold text-[12px] shadow-sm">{selectedPageData?.name || "Page Name"}</div>
                                      <div className="text-[10px] font-medium opacity-80">Sponsored</div>
                                  </div>
                                </div>
                                <div className="absolute bottom-0 left-0 right-0 p-3.5 bg-gradient-to-t from-black/90 via-black/50 to-transparent flex flex-col gap-2 pb-6">
                                  <div className="text-white text-[12px] line-clamp-3 leading-snug drop-shadow-md">
                                      {selectedPostData?.message || ""}
                                  </div>
                                  <div className="bg-white/25 backdrop-blur-md border border-white/30 text-white text-center py-2.5 rounded-xl font-bold text-[13px] flex items-center justify-center gap-2 cursor-pointer hover:bg-white/35 transition shadow-lg mt-1">
                                      Send Message
                                  </div>
                                </div>
                            </div>
                          )}

                          {/* Marketplace Card */}
                          {previewMode === "marketplace" && (
                            <div className={`w-[280px] shrink-0 rounded-2xl shadow border overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-200 mx-auto ${theme === 'dark' ? 'bg-[#0D1117] border-slate-700' : 'bg-white border-gray-200'}`}>
                                <div className={`p-3.5 flex items-center justify-between border-b ${theme === 'dark' ? 'bg-[#1C2128] border-slate-700' : 'bg-slate-50 border-gray-100'}`}>
                                  <span className={`font-bold text-[13px] ${theme === 'dark' ? 'text-white' : 'text-[#050505]'}`}>Marketplace</span>
                                  <span className={`text-[11px] font-bold ${theme === 'dark' ? 'text-slate-400' : 'text-[#65676B]'}`}>Sponsored</span>
                                </div>
                                <div className="aspect-square w-full relative">
                                  {selectedPostData?.full_picture ? (
                                      <img loading="lazy" decoding="async" src={selectedPostData.full_picture} className="w-full h-full object-cover" alt="Ad" />
                                  ) : (
                                      <div className={`w-full h-full flex items-center justify-center text-xs ${theme === 'dark' ? 'bg-[#0B0F17] text-slate-500' : 'bg-gray-100 text-slate-400'}`}>No Image</div>
                                  )}
                                  <div className="absolute bottom-2.5 left-2.5 bg-black/70 text-white font-bold px-2.5 py-1 rounded-xl text-xs backdrop-blur-sm">$25</div>
                                </div>
                                <div className={`p-3.5 ${theme === 'dark' ? 'bg-[#0D1117]' : 'bg-white'}`}>
                                  <div className={`font-bold text-[14px] line-clamp-1 mb-1 ${theme === 'dark' ? 'text-white' : 'text-[#050505]'}`}>{selectedPageData?.name || "Product"}</div>
                                  <div className={`text-[12px] line-clamp-2 mb-3 leading-snug ${theme === 'dark' ? 'text-slate-400' : 'text-[#65676B]'}`}>{selectedPostData?.message || ""}</div>
                                  <button className={`w-full py-2 rounded-xl text-[13px] font-bold transition ${theme === 'dark' ? 'bg-[#1C2128] text-white hover:bg-[#4E4F50]' : 'bg-[#E4E6EB] text-[#050505] hover:bg-slate-200'}`}>Shop Now</button>
                                </div>
                            </div>
                          )}

                        </>
                      ) : (
                        <div className={`w-full h-full flex flex-col items-center justify-center ${theme === 'dark' ? 'text-slate-600' : 'text-gray-400'}`}>
                          <span className="text-4xl mb-2">👁️</span>
                          <p className="text-sm font-medium">Select a post to see preview</p>
                        </div>
                      )}
                    </div>
                  </div>
                  {/* --- Action Buttons (Close / Publish) នៅបាតខាងឆ្វេង --- */}
                  <div className={`p-5 rounded-2xl border flex flex-col sm:flex-row justify-between items-center gap-4 shadow-sm w-full mt-2 mb-16 md:mb-4 relative z-30 ${theme === 'dark' ? 'bg-[#0D1117] border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-900'}`}>
                    <div className="text-[12px] hidden sm:block opacity-80">
                      By clicking Publish, you acknowledge Meta's <span className="text-[#1877F2] cursor-pointer hover:underline">Terms and Conditions</span>.
                    </div>
                    <div className="flex gap-3 w-full sm:w-auto justify-end">
                      <button 
                        type="button" 
                        onClick={() => setActiveTab("MANAGE")}
                        className={`px-6 py-3 border rounded-xl font-bold text-[14px] transition shadow-sm cursor-pointer ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-slate-200 hover:bg-[#4E4F50]' : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'}`}
                      >
                        Close
                      </button>
                      
                      {isExpiredClient ? (
                        <button
                          type="button"
                          data-allow-expired="true"
                          onClick={() => handleTabChange('PAYMENTS')}
                          className="px-8 py-3.5 rounded-xl font-black text-[14px] transition-all cursor-pointer bg-rose-600 hover:bg-rose-700 text-white shadow-lg shadow-rose-500/25 active:scale-[0.98]"
                        >
                          <span className="flex items-center justify-center gap-2">
                            <span>🔒</span>
                            <span>{lang === 'kh' ? 'បន្តកញ្ចប់ $5/ខែ ដើម្បី Boost' : 'Renew $5/mo to Boost'}</span>
                          </span>
                        </button>
                      ) : (
                        <button 
                          type="submit" 
                          disabled={loading || !selectedPost || isBudgetError} 
                          className={`px-8 py-3.5 rounded-xl font-black text-[14px] transition-all cursor-pointer relative ${
                            loading || !selectedPost || isBudgetError 
                              ? (theme === 'dark' ? 'bg-[#1C2128] text-slate-500 cursor-not-allowed border border-slate-700' : 'bg-[#E4E6EB] text-[#BCC0C4] cursor-not-allowed border border-slate-300') 
                              : 'btn-futuristic btn-shimmer active:scale-[0.98]'
                          }`}
                        >
                          {loading ? (
                            <span className="relative z-10 flex items-center justify-center gap-2">
                              <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                              <span>{lang === 'kh' ? 'កំពុងបោះពុម្ព...' : 'Publishing...'}</span>
                            </span>
                          ) : (
                            <span className="relative z-10 flex items-center justify-center gap-2">
                              <span className="text-base">🚀</span>
                              <span>{lang === 'kh' ? 'Boost ឥឡូវនេះ (Publish)' : 'Boost Now (Publish)'}</span>
                            </span>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                </div>

              </form>
            )}

            {/* ============================================== */}
            {/* 🌟 ផ្ទាំង Select Post Modal (រចនាបែប Facebook Ads Manager 100%) */}
            {/* ============================================== */}
            {isPostMenuOpen && (
            <div className="fixed inset-0 z-[999999] flex items-center justify-center bg-black/75 backdrop-blur-md p-4 animate-in fade-in duration-200">
              <div className={`rounded-xl shadow-2xl w-full max-w-5xl overflow-hidden flex flex-col h-[85vh] transform transition-all ${theme === 'dark' ? 'bg-[#0D1117] border border-slate-700 text-slate-100' : 'bg-white border border-slate-300 text-slate-900'}`}>
                  
                  <div className={`px-6 py-4 border-b flex justify-between items-center ${theme === 'dark' ? 'border-slate-700 bg-[#1C2128]' : 'border-slate-200 bg-[#F5F6F8]'}`}>
                    <div>
                      <h2 className="font-bold text-[18px]">Select post</h2>
                      <p className="text-[13px] text-slate-500">Select 1 post to display in your ad.</p>
                    </div>
                    <button type="button" onClick={() => setIsPostMenuOpen(false)} className="text-[24px] leading-none text-slate-400 hover:text-red-500 cursor-pointer">&times;</button>
                  </div>

                  <div className={`px-6 py-2.5 border-b flex items-center gap-6 text-[13px] font-bold ${theme === 'dark' ? 'border-slate-700 bg-[#0B0F17]' : 'border-slate-200 bg-white'}`}>
                    <span className="text-[#1877F2] border-b-[3px] border-[#1877F2] pb-2 cursor-pointer flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-[#1877F2]"></span> Facebook</span>
                    <span className="text-slate-500 hover:text-slate-700 cursor-pointer flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-[#E1306C]"></span> Instagram</span>
                    <span className="text-slate-500 hover:text-slate-700 cursor-pointer flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-[#F5C33B]"></span> Partner Content</span>
                  </div>

                  {/* 🌟 ប្រអប់ Filter Dropdown និង Search ថ្មីដូច Facebook 100% */}
                  <div className={`px-4 py-2 border-b flex items-center gap-3 ${theme === 'dark' ? 'border-slate-700 bg-[#0D1117]' : 'border-slate-200 bg-white'}`}>
                    <div className="text-[12px] text-slate-500 font-medium whitespace-nowrap">Filter by:</div>
                    
                    {/* Dropdown ជ្រើសរើសប្រភេទ Post (All, Published, Ads, Scheduled, Available) */}
                    <div className="relative">
                      <button 
                        type="button"
                        onClick={() => setIsPostFilterMenuOpen(!isPostFilterMenuOpen)}
                        className={`flex items-center justify-between border rounded p-1.5 px-3 text-[13px] font-semibold outline-none min-w-[160px] shadow-xs transition-colors cursor-pointer ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-[#F0F2F5] hover:bg-[#E4E6EB] border-[#CED0D4] text-[#050505]'}`}
                      >
                        <span>{postFilterType}</span>
                        <span className="text-[10px] ml-2 text-slate-500">▼</span>
                      </button>
                      
                      {isPostFilterMenuOpen && (
                        <>
                          <div className="fixed inset-0 z-40" onClick={() => setIsPostFilterMenuOpen(false)}></div>
                          <div className={`absolute top-full left-0 mt-1 w-[220px] border rounded-lg shadow-xl z-50 py-1.5 ${theme === 'dark' ? 'bg-[#0D1117] border-slate-600 text-white' : 'bg-white border-[#CED0D4] text-[#050505]'}`}>
                            {['All post types', 'Published posts', 'Ads posts', 'Scheduled posts', 'Available posts only'].map((type) => (
                              <div 
                                key={type}
                                onClick={() => { setPostFilterType(type); setIsPostFilterMenuOpen(false); }}
                                className={`px-3 py-2 flex items-center gap-3 cursor-pointer text-[13px] transition-colors ${theme === 'dark' ? 'hover:bg-[#1C2128]' : 'hover:bg-[#F0F2F5]'}`}
                              >
                                <span className="w-4 flex justify-center text-[#1877F2] font-bold text-[14px]">
                                  {postFilterType === type ? '✓' : ''}
                                </span>
                                <span>{type}</span>
                              </div>
                            ))}
                          </div>
                        </>
                      )}
                    </div>

                    {/* ប្រអប់ Search សម្រាប់ស្វែងរក Post តាម Keywords ឬ ID */}
                    <div className="relative w-full max-w-sm ml-2">
                      <span className="absolute left-3 top-2 text-slate-500 text-[12px] font-bold">🔍</span>
                      <input 
                        type="text" 
                        value={postSearchQuery}
                        onChange={(e) => setPostSearchQuery(e.target.value)}
                        placeholder="Post, image or video IDs, or other keywords" 
                        className={`w-full border rounded p-1.5 pl-8 text-[12px] outline-none shadow-xs transition-colors focus:border-[#1877F2] ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white placeholder-slate-400' : 'bg-white hover:bg-[#F5F6F8] border-[#CED0D4] text-[#050505] placeholder-[#65676B]'}`} 
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => refreshPostsEngagement(true)}
                      className={`ml-auto px-3 py-1.5 rounded border text-[12px] font-semibold cursor-pointer transition-colors ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-slate-200 hover:bg-slate-700' : 'bg-[#F0F2F5] border-[#CED0D4] text-[#050505] hover:bg-[#E4E6EB]'}`}
                    >
                      🔄 Refresh
                    </button>
                  </div>

                  <div
                    className="flex-1 overflow-y-auto overflow-x-auto p-0 custom-scrollbar"
                    onScroll={(e) => {
                      const el = e.currentTarget;
                      if (el.scrollHeight - el.scrollTop - el.clientHeight < 200) {
                        loadMorePosts();
                      }
                    }}
                  >
                    <table className="w-full text-left border-collapse min-w-[950px]">
                      <thead className={`sticky top-0 z-10 text-[11px] uppercase font-bold border-b ${theme === 'dark' ? 'bg-[#0B0F17] border-slate-700 text-slate-400' : 'bg-[#F0F2F5] border-slate-200 text-slate-500'}`}>
                        <tr>
                          <th className="p-3 w-10 text-center border-r border-slate-200 dark:border-slate-700">
                            <input type="checkbox" className="w-3.5 h-3.5 accent-[#1877F2]" />
                          </th>
                          <th className="p-3 min-w-[350px] border-r border-slate-200 dark:border-slate-700">Facebook post</th>
                          <th className="p-3 min-w-[150px] border-r border-slate-200 dark:border-slate-700">Post ID</th>
                          <th className="p-3 min-w-[100px] border-r border-slate-200 dark:border-slate-700">Source</th>
                          <th className="p-3 min-w-[100px] border-r border-slate-200 dark:border-slate-700">Media</th>
                          <th className="p-3 min-w-[120px]">Date created</th>
                        </tr>
                      </thead>
                      <tbody className={`text-[13px] ${theme === 'dark' ? 'divide-slate-700' : 'divide-slate-200'} divide-y`}>
                        {(() => {
                          // 🌟 រូបមន្ត Filter កាត់គ្រោះ (ធានាចេញ ១០០% ទោះ Facebook បោះទិន្នន័យមកទម្រង់ណាក៏ដោយ)
                          const filteredPosts = posts.filter(post => {
                            // បើអត់វាយអក្សរ Search ទេ គឺឱ្យវាបង្ហាញ Post ទាំងអស់មកមុនសិន
                            if (!postSearchQuery || postSearchQuery.trim() === "") return true;

                            // ការពារការគាំងពេលវាយ Search
                            const query = postSearchQuery.toLowerCase().trim();
                            const messageMatch = (post.message || "").toLowerCase().includes(query);
                            const storyMatch = (post.story || "").toLowerCase().includes(query);
                            const idMatch = (post.id || "").toLowerCase().includes(query);
                            
                            return messageMatch || storyMatch || idMatch;
                          });

                          return fetchingPosts ? (
                            <tr>
                              <td colSpan={6} className="text-center py-20 text-slate-500 font-medium text-[14px]">
                                <div className="w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto mb-3"></div>
                                កំពុងទាញយកទិន្នន័យពី Facebook...
                              </td>
                            </tr>
                          ) : filteredPosts.length === 0 ? (
                            <tr>
                              <td colSpan={6} className="text-center py-20 text-slate-400 font-medium">គ្មាន Post ណាមួយត្រូវបានរកឃើញទេ</td>
                            </tr>
                          ) : (
                            filteredPosts.map((post) => {
                              const isSelected = tempSelectedPost === post.id;
                              
                              let mediaType = "Photo";
                              if (post.full_picture?.includes(".mp4") || post.status_type === "added_video") mediaType = "Video";
                              else if (post.attachments?.data?.[0]?.subattachments) mediaType = "Album";

                              return (
                                <tr 
                                  key={post.id}
                                  onClick={() => setTempSelectedPost(post.id)}
                                  className={`cursor-pointer transition-colors ${
                                    isSelected 
                                      ? (theme === 'dark' ? 'bg-blue-900/30' : 'bg-[#EBF5FF]') 
                                      : (theme === 'dark' ? 'hover:bg-[#1C2128]' : 'hover:bg-slate-50')
                                  }`}
                                >
                                  <td className="p-3 text-center align-middle border-r border-slate-200 dark:border-slate-700">
                                    <input 
                                      type="radio" 
                                      name="modalPostRadio" 
                                      checked={isSelected}
                                      onChange={() => setTempSelectedPost(post.id)}
                                      className="w-4 h-4 text-[#1877F2] cursor-pointer accent-[#1877F2]"
                                    />
                                  </td>
                                  <td className="p-3 align-middle border-r border-slate-200 dark:border-slate-700">
                                    <div className="flex items-start gap-3">
                                      {post.full_picture ? (
                                        <img
                                          loading="lazy"
                                          decoding="async"
                                          src={post.full_picture}
                                          onMouseEnter={(e) => {
                                            const rect = e.currentTarget.getBoundingClientRect();
                                            const cardW = 340;
                                            const cardH = 460;
                                            const left = Math.min(rect.right + 14, window.innerWidth - cardW - 16);
                                            const top = Math.max(16, Math.min(rect.top - 80, window.innerHeight - cardH - 16));
                                            setHoveredPostThumb({ post, x: left, y: top });
                                          }}
                                          onMouseLeave={() => setHoveredPostThumb(null)}
                                          className="w-[50px] h-[50px] object-cover rounded shadow-sm shrink-0 cursor-zoom-in transition-transform hover:scale-105 hover:ring-2 hover:ring-[#1877F2]"
                                          alt="Thumbnail"
                                        />
                                      ) : (
                                        <div className="w-[50px] h-[50px] bg-slate-200 rounded shrink-0 flex items-center justify-center text-[10px] text-slate-500">No Img</div>
                                      )}
                                      <div className="flex flex-col min-w-0">
                                        <span className={`font-medium text-[13px] line-clamp-2 leading-snug ${theme === 'dark' ? 'text-slate-200' : 'text-[#050505]'}`}>
                                          {post.message || post.story || "[គ្មានអត្ថបទ]"}
                                        </span>

                                        <div className="flex items-center gap-4 text-[12px] font-bold text-slate-500 mt-2">
                                          <span className="flex items-center gap-1.5">
                                            <div className="w-4 h-4 bg-[#F5C33B] text-white rounded-full flex items-center justify-center text-[9px] shadow-sm">👍</div>
                                            {post.likesCount ?? post.reactions?.summary?.total_count ?? post.likes?.summary?.total_count ?? 0}
                                          </span>
                                          <span className="flex items-center gap-1.5">
                                            <div className="w-4 h-4 bg-slate-300 text-white rounded-full flex items-center justify-center text-[9px] shadow-sm transform scale-x-[-1]">💬</div>
                                            {post.commentsCount ?? post.comments?.summary?.total_count ?? 0}
                                          </span>
                                          <span className="flex items-center gap-1.5">
                                            <div className="w-4 h-4 bg-[#1877F2] text-white rounded-full flex items-center justify-center text-[10px] shadow-sm">➦</div>
                                            {post.sharesCount ?? post.shares?.count ?? 0}
                                          </span>
                                        </div>
                                      </div>
                                    </div>
                                  </td>
                                  <td className={`p-3 align-middle text-[12.5px] border-r border-slate-200 dark:border-slate-700 ${theme === 'dark' ? 'text-slate-400' : 'text-slate-600'}`}>{post.id}</td>
                                  <td className={`p-3 align-middle text-[12.5px] font-semibold border-r border-slate-200 dark:border-slate-700 ${theme === 'dark' ? 'text-slate-300' : 'text-slate-800'}`}>
                                    <span className="flex items-center gap-1.5"><span className="w-3 h-3 bg-slate-800 text-white rounded-full flex items-center justify-center text-[8px]">f</span> Feed</span>
                                  </td>
                                  <td className={`p-3 align-middle text-[12.5px] font-semibold border-r border-slate-200 dark:border-slate-700 ${theme === 'dark' ? 'text-slate-300' : 'text-slate-800'}`}>{mediaType}</td>
                                  <td className={`p-3 align-middle text-[12.5px] ${theme === 'dark' ? 'text-slate-400' : 'text-slate-600'}`}>
                                    {post.created_time ? new Date(post.created_time).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '-'}
                                  </td>
                                </tr>
                              );
                            })
                          );
                        })()}
                        {!fetchingPosts && loadingMorePosts && (
                          <tr>
                            <td colSpan={6} className="text-center py-4 text-slate-500 font-medium text-[12.5px]">
                              <div className="inline-flex items-center gap-2">
                                <div className="w-4 h-4 border-2 border-[#1877F2] border-t-transparent rounded-full animate-spin"></div>
                                <span>កំពុងទាញយក Post បន្ថែមទៀត...</span>
                              </div>
                            </td>
                          </tr>
                        )}
                        {!fetchingPosts && !loadingMorePosts && postsNextCursor && !postSearchQuery.trim() && (
                          <tr>
                            <td colSpan={6} className="text-center py-3">
                              <button
                                type="button"
                                onClick={loadMorePosts}
                                className="text-[12.5px] font-semibold text-[#1877F2] hover:underline cursor-pointer"
                              >
                                អូសចុះក្រោម ឬ ចុចទីនេះដើម្បីបង្ហាញ Post បន្ថែម...
                              </button>
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>

                  <div className={`p-4 flex justify-between items-center ${theme === 'dark' ? 'border-t border-slate-700 bg-[#1C2128]' : 'border-t border-slate-200 bg-[#F5F6F8]'}`}>
                    <div className="flex items-center gap-3">
                      <span className="text-[13px] font-bold text-slate-500">
                        {tempSelectedPost ? '1 of 1 selected' : '0 of 1 selected'}
                      </span>
                      {tempSelectedPost && <span className="text-[13px] font-bold text-slate-400">Post</span>}
                    </div>
                    <div className="flex gap-2">
                      <button 
  type="button" 
  disabled={!tempSelectedPost}
  onClick={() => {
    if (postSelectionContext === 'duplicate') {
      // ១. ប្ដូរលេខ Post ID ទៅតាម Post ដែលបងទើបតែរើស
      setDuplicatePostId(tempSelectedPost);
      
      // ២. ប្ដូរឈ្មោះ Ad ថ្មីឱ្យត្រូវតាមអត្ថបទរបស់ Post ថ្មីដោយស្វ័យប្រវត្តិ
      const selectedPostObj = posts.find(p => p.id === tempSelectedPost);
      if (selectedPostObj && (selectedPostObj.message || selectedPostObj.story)) {
        const shortMsg = (selectedPostObj.message || selectedPostObj.story).slice(0, 35);
        setDuplicateAdName(`Post: "${shortMsg}..." - Copy`);
      }
    } else {
      saveParam("selectedPost", tempSelectedPost, setSelectedPost);
    }
    setIsPostMenuOpen(false);
  }} 
  className="px-6 py-1.5 rounded-md font-bold text-[14px] text-white bg-[#1877F2] hover:bg-[#166FE5] disabled:bg-[#E4E6EB] disabled:text-[#BCC0C4] transition cursor-pointer shadow-sm"
>
  Continue
</button>
                    </div>
                  </div>

                </div>
              </div>
            )}

            {/* ========================================================= */}
            {/* ផ្ទាំងគ្រប់គ្រងយុទ្ធនាការ (MANAGE) - Full Dark/Light Mode Supported */}
            {/* ========================================================= */}
            {activeTab === "MANAGE" && (
              <div className={`rounded-3xl border shadow-xl overflow-hidden backdrop-blur-xl animate-in fade-in duration-300 h-full flex flex-col min-h-[750px] mb-8 font-sans transition-all ${theme === 'dark' ? 'bg-[#0D1117]/85 border-slate-800/80 text-slate-100' : 'bg-white/95 border-slate-200/80 text-slate-900'}`}>
                {/* ========================================================= */}
                {/* 🌟 ផ្នែកប្រអប់សង្ខេបស្ថិតិទាំង ៤ (Bento-Grid & Neon Metrics) */}
                {/* ========================================================= */}
                <div className={`grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 p-4 border-b transition-colors ${
                  theme === 'dark' ? 'bg-[#0D1117]/60 border-slate-800/80' : 'bg-slate-50/70 border-slate-200/80'
                }`}>
                  
                  {/* 1. លទ្ធផលសរុប & យុទ្ធនាការ Active (Results & Active Campaigns) */}
                  {(() => {
                    const activeCampaigns = campaignsList.filter(
                      (c: any) => resolveCampaignDeliveryStatus(c, adsList) === "ACTIVE"
                    );
                    const activeResults = activeCampaigns.reduce((acc, c) => {
                      const res = getResults(getInsights(c), c.objective);
                      return acc + (res !== "-" ? Number(res) : 0);
                    }, 0);
                    const activeSpend = activeCampaigns.reduce((acc, c) => {
                      const ins = getInsights(c);
                      return acc + parseFloat(ins?.spend || "0");
                    }, 0);
                    const totalCpa = activeResults > 0 ? activeSpend / activeResults : 0;

                    return (
                      <div className={`relative overflow-hidden p-4 rounded-2xl border shadow-xs flex flex-col justify-between gap-3 group transition-all duration-300 hover:-translate-y-1 hover:shadow-lg backdrop-blur-md ${
                        theme === 'dark' ? 'bg-[#161B22]/80 border-slate-800/80 hover:border-emerald-500/50' : 'bg-white/90 border-slate-200/80 hover:border-emerald-300'
                      }`}>
                        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-emerald-400 via-teal-500 to-blue-500"></div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-wider truncate">
                            {lang === 'kh' ? 'លទ្ធផលសរុប' : 'Results'}
                          </span>
                          <div className="w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-400 flex items-center justify-center shrink-0 transition-transform duration-300 group-hover:scale-110">
                            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
                            </svg>
                          </div>
                        </div>
                        <div className="flex items-baseline gap-2 flex-wrap min-w-0">
                          <span className="text-2xl sm:text-3xl font-black text-emerald-500 tracking-tight truncate tabular-nums">
                            {formatNumber(activeResults)}
                          </span>
                          <span
                            className="text-xs sm:text-sm font-black text-blue-600 dark:text-blue-400 tabular-nums whitespace-nowrap"
                            title="Total Cost Per Result (CPA)"
                          >
                            / ${totalCpa.toFixed(2)} CPA
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-1 text-[11px] font-bold">
                          <span className="flex items-center gap-1.5 text-emerald-500/90 truncate">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shadow-[0_0_6px_#10B981] animate-pulse"></span> Messages • {activeCampaigns.length} Active
                          </span>
                          <span className="px-1.5 py-0.5 rounded-md text-[10px] font-black bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 flex items-center gap-0.5 shadow-[0_0_8px_rgba(16,185,129,0.2)]">
                            +24.6% ↗
                          </span>
                        </div>
                      </div>
                    );
                  })()}

                  {/* 3. ចំណាយសរុប & ថវិកាប្រចាំថ្ងៃ (Spent / Daily Budget) */}
                  {(() => {
                    const totalSpentCents = campaignsList.reduce((acc, c) => {
                      const ins = getInsights(c);
                      return acc + (ins?.spend ? Number(ins.spend) : 0);
                    }, 0) * 100;
                    const { totalDailyBudgetCents, activeCount } = getActiveDailyBudgetSummary();
                    const spendPct = totalDailyBudgetCents > 0
                      ? Math.min(100, Math.round((totalSpentCents / totalDailyBudgetCents) * 100))
                      : 0;

                    return (
                      <div className={`relative overflow-hidden p-4 rounded-2xl border shadow-xs flex flex-col justify-between gap-2.5 group transition-all duration-300 hover:-translate-y-1 hover:shadow-lg backdrop-blur-md ${
                        theme === 'dark' ? 'bg-[#161B22]/80 border-slate-800/80 hover:border-rose-500/50' : 'bg-white/90 border-slate-200/80 hover:border-rose-300'
                      }`}>
                        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-rose-500 via-orange-500 to-amber-400"></div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-wider truncate">
                            {lang === 'kh' ? 'ចំណាយ / ថវិកាប្រចាំថ្ងៃ' : 'Spend / Daily Budget'}
                          </span>
                          <div className="w-8 h-8 rounded-xl bg-rose-500/10 text-rose-600 dark:bg-rose-500/20 dark:text-rose-400 flex items-center justify-center shrink-0 transition-transform duration-300 group-hover:scale-110">
                            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <rect x="2" y="5" width="20" height="14" rx="2"/>
                              <line x1="2" y1="10" x2="22" y2="10"/>
                            </svg>
                          </div>
                        </div>
                        <div className="flex flex-col gap-1.5 min-w-0">
                          <div className="flex items-baseline gap-1.5 flex-wrap">
                            <span className="text-2xl sm:text-3xl font-black text-rose-500 tracking-tight truncate tabular-nums">
                              {formatCurrency(totalSpentCents)}
                            </span>
                            <span className="text-xs sm:text-sm font-black text-amber-500 dark:text-amber-400 tabular-nums whitespace-nowrap" title="Daily Budget Target (Active Only)">
                              / {formatCurrency(totalDailyBudgetCents)}
                            </span>
                          </div>
                          <div className={`w-full h-1.5 rounded-full overflow-hidden ${theme === 'dark' ? 'bg-slate-800' : 'bg-slate-200/80'}`}>
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-rose-500 to-amber-400 transition-all duration-500"
                              style={{ width: `${spendPct}%` }}
                            />
                          </div>
                        </div>
                        <div className="flex items-center justify-between gap-1 text-[11px] font-bold">
                          <span className="flex items-center gap-1.5 text-rose-500/90 truncate">
                            <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shadow-[0_0_6px_#F43F5E] animate-pulse"></span>
                            {getSelectedDateLabel()} • <span className="text-amber-500 dark:text-amber-400">{activeCount} Active</span>
                          </span>
                          <span className="px-1.5 py-0.5 rounded-md text-[10px] font-black bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30 flex items-center gap-1 shadow-[0_0_8px_rgba(244,63,94,0.2)] shrink-0">
                            <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-ping"></span> LIVE
                          </span>
                        </div>
                      </div>
                    );
                  })()}

                  {/* 4. ចំនួនបង្ហាញ (Impressions) */}
                  <div className={`relative overflow-hidden p-4 rounded-2xl border shadow-xs flex flex-col justify-between gap-3 group transition-all duration-300 hover:-translate-y-1 hover:shadow-lg backdrop-blur-md ${
                    theme === 'dark' ? 'bg-[#161B22]/80 border-slate-800/80 hover:border-purple-500/50' : 'bg-white/90 border-slate-200/80 hover:border-purple-300'
                  }`}>
                    <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-purple-500 to-indigo-600"></div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-wider truncate">
                        {lang === 'kh' ? 'ចំនួនបង្ហាញ' : 'Impressions'}
                      </span>
                      <div className="w-8 h-8 rounded-xl bg-purple-500/10 text-purple-600 dark:bg-purple-500/20 dark:text-purple-400 flex items-center justify-center shrink-0 transition-transform duration-300 group-hover:scale-110">
                        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                          <circle cx="12" cy="12" r="3"/>
                        </svg>
                      </div>
                    </div>
                    <div className="text-2xl sm:text-3xl font-black text-purple-600 dark:text-purple-400 tracking-tight truncate tabular-nums">
                      {formatNumber(campaignsList.reduce((acc, c) => acc + Number(getInsights(c)?.impressions || 0), 0))}
                    </div>
                    <div className="flex items-center justify-between gap-1 text-[11px] font-bold">
                      <span className="flex items-center gap-1.5 text-purple-500/90 truncate">
                        <span className="w-1.5 h-1.5 rounded-full bg-purple-500 shadow-[0_0_6px_#A855F7] animate-pulse"></span> Views
                      </span>
                      <span className="px-1.5 py-0.5 rounded-md text-[10px] font-black bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 flex items-center gap-0.5 shadow-[0_0_8px_rgba(16,185,129,0.2)]">
                        +32.1% ↗
                      </span>
                    </div>
                  </div>

                  {/* 5. អ្នកបានឃើញ (Reach) */}
                  <div className={`relative overflow-hidden p-4 rounded-2xl border shadow-xs flex flex-col justify-between gap-3 group transition-all duration-300 hover:-translate-y-1 hover:shadow-lg backdrop-blur-md ${
                    theme === 'dark' ? 'bg-[#161B22]/80 border-slate-800/80 hover:border-teal-500/50' : 'bg-white/90 border-slate-200/80 hover:border-teal-300'
                  }`}>
                    <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-teal-400 to-cyan-600"></div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-wider truncate">
                        {lang === 'kh' ? 'អ្នកបានឃើញ' : 'Reach'}
                      </span>
                      <div className="w-8 h-8 rounded-xl bg-teal-500/10 text-teal-600 dark:bg-teal-500/20 dark:text-teal-400 flex items-center justify-center shrink-0 transition-transform duration-300 group-hover:scale-110">
                        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <circle cx="12" cy="12" r="10"/>
                          <line x1="2" y1="12" x2="22" y2="12"/>
                          <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>
                        </svg>
                      </div>
                    </div>
                    <div className="text-2xl sm:text-3xl font-black text-teal-600 dark:text-teal-400 tracking-tight truncate tabular-nums">
                      {formatNumber(campaignsList.reduce((acc, c) => acc + Number(getInsights(c)?.reach || 0), 0))}
                    </div>
                    <div className="flex items-center justify-between gap-1 text-[11px] font-bold">
                      <span className="flex items-center gap-1.5 text-teal-500/90 truncate">
                        <span className="w-1.5 h-1.5 rounded-full bg-teal-500 shadow-[0_0_6px_#14B8A6] animate-pulse"></span> Unique
                      </span>
                      <span className="px-1.5 py-0.5 rounded-md text-[10px] font-black bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 flex items-center gap-0.5 shadow-[0_0_8px_rgba(16,185,129,0.2)]">
                        +15.8% ↗
                      </span>
                    </div>
                  </div>

                </div>

                {/* 📊 {lang === 'kh' ? 'ក្រាហ្វវិភាគទិន្នន័យ' : 'Analytics Chart'} Messages & ការបែងចែកចំណាយរបស់ Ads ទាំងអស់ */}
                <TradingViewAnalytics
                  lang={lang}
                  theme={theme}
                  selectedAdAccount={selectedAdAccount}
                  isFbConnected={isFbConnected}
                  campaignsList={campaignsList}
                  onSelectCampaign={(campId, campName) => {
                    setActiveManageTab("CAMPAIGNS");
                    localStorage.setItem("activeManageTab", "CAMPAIGNS");

                    const matched = campaignsList.find(
                      (c) => String(c.id) === String(campId) || String(c.name) === String(campName)
                    );
                    const targetId = matched ? String(matched.id) : campId;

                    if (campId === "other-ads" || !matched) {
                      showToast(`📊 កំពុងរំកិលទៅកាន់តារាងយុទ្ធនាការ: "${campName}"`, "info");
                      setTimeout(() => {
                        const firstRow = document.querySelector('[id^="campaign-row-"]');
                        if (firstRow) firstRow.scrollIntoView({ behavior: "smooth", block: "center" });
                      }, 100);
                      return;
                    }

                    setSelectedCampaigns([targetId]);
                    setHighlightedCampaignId(targetId);
                    showToast(`🎯 បានរំកិលទៅកាន់: "${campName}"`, "info");

                    setTimeout(() => {
                      const rowEl = document.getElementById(`campaign-row-${targetId}`);
                      if (rowEl) {
                        rowEl.scrollIntoView({ behavior: "smooth", block: "center" });
                      }
                    }, 100);

                    setTimeout(() => {
                      setHighlightedCampaignId((prev) => (prev === targetId ? null : prev));
                    }, 3500);
                  }}
                />

                {/* របារឧបករណ៍ខាងលើ (Toolbar) */}
                <div className={`flex flex-col gap-3 p-3 border-b sticky top-[64px] z-10 transition-colors backdrop-blur-md ${theme === 'dark' ? 'bg-[#0D1117]/85 border-slate-800 text-white' : 'bg-white/85 border-slate-200 text-slate-800'}`}>
                  
                  {/* ជួរទី១៖ ប៊ូតុងបញ្ជាសកម្មភាព (Create, Duplicate, Edit, Delete) */}
                  <div className="grid grid-cols-2 sm:flex sm:items-center gap-2.5 w-full">
                    <button 
                      onClick={() => setActiveTab("CREATE")}
                      className="btn-futuristic-emerald btn-shimmer py-2.5 px-4 rounded-xl text-[13px] flex items-center justify-center gap-1.5 cursor-pointer shadow-md"
                    >
                      <span className="relative z-10 flex items-center gap-1.5">
                        <span className="text-base font-black">+</span> <span>Create</span>
                      </span>
                    </button>
                    {/* 🌟 ប៊ូតុង Edit ធំខាងលើ (Smart Full Edit ៣ ក្នុង ១) */}
                    <button 
                      type="button"
                      onClick={() => handleOpenFullEditModal()}
                      className="btn-futuristic py-2.5 px-4 rounded-xl text-[13px] flex items-center justify-center gap-1.5 cursor-pointer shadow-md"
                    >
                      <span className="text-sm">✎</span> Edit
                    </button>
                    {/* 🌟 ប៊ូតុង Duplicate ធំខាងលើ ដើរតាមតួនាទីរបស់ Tab ទាំង ៣ (Campaigns, Ad sets, Ads) */}
                    <button 
                      type="button"
                      onClick={() => handleDuplicate()}
                      className="btn-futuristic-indigo py-2.5 px-4 rounded-xl text-[13px] flex items-center justify-center gap-1.5 cursor-pointer shadow-md"
                    >
                      <span className="text-sm">📋</span> Duplicate
                    </button>
                    {/* 🌟 ប៊ូតុង Delete ធំខាងលើ៖ Select ប៉ុស្តិ៍ណា លុបតែប៉ុស្តិ៍នោះតាម Tab នីមួយៗ (ហាមប៉ះពាល់កន្លែងផ្សេង) */}
                    <button 
                      type="button"
                      onClick={() => handleDeleteSelectedAds()}
                      className="btn-futuristic-rose py-2.5 px-4 rounded-xl text-[13px] flex items-center justify-center gap-1.5 cursor-pointer shadow-md"
                    >
                      <span className="text-sm">🗑️</span> Delete
                    </button>

                    {/* 📊 ប៊ូតុង Export Report to Excel / CSV */}
                    <button 
                      type="button"
                      onClick={handleExportReport}
                      className="btn-futuristic-emerald py-2.5 px-4 rounded-xl text-[13px] flex items-center justify-center gap-1.5 cursor-pointer shadow-md hover:scale-[1.02] active:scale-[0.98] transition-all"
                      title="ទាញយករបាយការណ៍ចំណាយ Ad ជា Excel / CSV (Export Excel)"
                    >
                      <span className="text-sm">📊</span> 
                      <span className="font-bold">Export Excel</span>
                    </button>

                    {/* 📩 ប៊ូតុងផ្ញើរបាយការណ៍ទៅ Telegram */}
                    <button 
                      type="button"
                      onClick={() => sendTelegramDailyReport(false)}
                      className="btn-futuristic-cyan py-2.5 px-4 rounded-xl text-[13px] flex items-center justify-center gap-1.5 cursor-pointer shadow-md hover:scale-[1.02] active:scale-[0.98] transition-all"
                      title="ផ្ញើរបាយការណ៍សង្ខេបទៅ Telegram ភ្លាមៗ"
                    >
                      <span className="text-sm">✈️</span> 
                      <span className="font-bold">ផ្ញើរបាយការណ៍ទៅ Telegram</span>
                    </button>

                    {/* 🎯 Smart Ad Rules (ច្បាប់បិទ Ad ស្វ័យប្រវត្តិកុំឱ្យខាតលុយ) */}
                    <button 
                      type="button"
                      onClick={() => setIsSmartRulesModalOpen(true)}
                      className="btn-futuristic-glass sm:ml-auto col-span-2 sm:col-span-1 py-2.5 px-4 rounded-xl text-[13px] flex items-center justify-center gap-2 cursor-pointer shadow-md border border-indigo-500/40 text-indigo-300 hover:text-white"
                      title="Smart Ad Rules (ច្បាប់បិទ Ad ស្វ័យប្រវត្តិការពារកុំឱ្យខាតលុយ)"
                    >
                      <span className="radar-pulse-ring w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_8px_#10B981]"></span>
                      <span className="font-black">🎯 Smart Rules</span>
                      <span className="hidden lg:inline text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 uppercase tracking-wider font-extrabold">
                        Auto Guard ON
                      </span>
                    </button>
                  </div>
                  
                  {/* ជួរទី២៖ "Updated just now", "Discard drafts" និង "Review & publish" ដាក់មួយជួរ 
                      ព្រមទាំងដាក់ hidden sm:flex ដើម្បីលាក់វាចោលនៅលើ Mobile App និងបង្ហាញតែលើ Web */}
                  <div className="hidden sm:flex items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-700 w-full flex-wrap">
                    <div className="flex items-center gap-2">
                      <span className={`flex items-center gap-1.5 text-[12px] ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>
                        <span className="w-2 h-2 rounded-full bg-emerald-500"></span> Updated just now
                      </span>
                      <button 
                        type="button"
                        onClick={handleManualRefresh} 
                        disabled={isRefreshing}
                        className={`transition-all text-base p-1.5 rounded-xl cursor-pointer border shadow-xs flex items-center justify-center hover:-translate-y-0.5 active:translate-y-0 ${
                          theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white hover:bg-[#4E4F50]' : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                        }`} 
                        title="Refresh data"
                      >
                        <span className={`inline-block ${isRefreshing ? 'animate-spin' : ''}`}>🔄</span>
                      </button>
                    </div>
                    
                    {/* អា ៣ ហ្នឹងតម្រៀបជាជួរតែមួយ (រត់លើ Desktop ប៉ុណ្ណោះ លាក់លើ Mobile) */}
                    <div className="flex items-center gap-2">
                      <span className={`text-[12px] font-medium hidden md:inline ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>Updated just now</span>
                      <button className={`font-semibold py-2 px-3.5 rounded-xl border text-xs transition-all cursor-pointer hover:-translate-y-0.5 active:translate-y-0 ${theme === 'dark' ? 'bg-[#1C2128] hover:bg-[#4E4F50] text-slate-200 border-slate-600' : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300'}`}>Discard drafts</button>
                      <button className="btn-futuristic btn-shimmer py-2 px-4 rounded-xl text-xs cursor-pointer shadow-md">
                        <span className="relative z-10">Review & publish</span>
                      </button>
                    </div>
                  </div>

                </div>
                

                {/* ========================================================= */}
                {/* 🌟 ផ្ទាំង Tab ទាំង ៣៖ បែងចែកដាច់ពីគ្នារវាង Website និង Mobile App ១០០% */}
                {/* ========================================================= */}

                {/* 1. សម្រាប់ WEBSITE (បង្ហាញចំនួន Selected ត្រឹមត្រូវតាមចំនួនจริง និងមានប៊ូតុង AI Audit ក្នុង Tab Ads) */}
                <div className={`sticky top-[118px] md:top-[74px] z-30 px-3 pt-2 border-b hidden md:flex flex-col sm:flex-row justify-between items-start sm:items-end text-[13px] select-none gap-2 transition-colors shadow-sm ${
                  theme === 'dark' ? 'bg-[#0B0F17] border-slate-700 text-slate-300' : 'bg-[#F5F6F8] border-slate-200 text-slate-700'
                }`}>
                  
                  {/* ផ្នែកខាងឆ្វេង៖ Tabs ទាំង ៣ */}
                  <div className="flex items-center gap-2 overflow-x-auto w-full sm:w-auto pb-1 custom-scrollbar">
                    
                    {/* Tab: Campaigns */}
                    <div className={`flex items-center gap-1.5 px-3 py-2 border-t border-l border-r rounded-t-md transition cursor-pointer shrink-0 ${
                      activeManageTab === 'CAMPAIGNS' 
                        ? (theme === 'dark' ? 'bg-[#0D1117] border-slate-700 border-b-[#0D1117] font-bold text-white -mb-[1px] shadow-sm' : 'bg-white border-slate-300 border-b-white font-bold text-slate-900 -mb-[1px] shadow-sm') 
                        : (theme === 'dark' ? 'border-transparent hover:bg-[#1C2128]' : 'border-transparent hover:bg-slate-200/60')
                    }`}>
                      <button onClick={() => { setActiveManageTab('CAMPAIGNS'); localStorage.setItem('activeManageTab', 'CAMPAIGNS'); }} className="flex items-center gap-1.5 cursor-pointer">
                        <span className="text-blue-500 font-bold">📁</span> 
                        <span>
                          Campaigns
                          {selectedCampaigns.filter(id => campaignsList.some(c => c.id === id)).length === 0 && campaignsList.length > 0 && ` (${campaignsList.length})`}
                        </span>
                      </button>
                      {selectedCampaigns.filter(id => campaignsList.some(c => c.id === id)).length > 0 && (
                        <span className="ml-1 px-2 py-0.5 bg-[#1877F2] text-white rounded-full text-[11px] font-bold flex items-center gap-1 shadow-xs">
                          {selectedCampaigns.filter(id => campaignsList.some(c => c.id === id)).length} selected
                          <span onClick={(e) => { e.stopPropagation(); handleEditCampaign(); }} className="hover:text-blue-200 cursor-pointer underline">Edit</span>
                        </span>
                      )}
                    </div>

                    {/* Tab: Ad sets (បង្ហាញចំនួន Selected តែពេលមានមែនទែន) */}
                    <div className={`flex items-center gap-1.5 px-3 py-2 border-t border-l border-r rounded-t-md transition cursor-pointer shrink-0 ${
                      activeManageTab === 'ADSETS' 
                        ? (theme === 'dark' ? 'bg-[#0D1117] border-slate-700 border-b-[#0D1117] font-bold text-white -mb-[1px] shadow-sm' : 'bg-white border-slate-300 border-b-white font-bold text-slate-900 -mb-[1px] shadow-sm') 
                        : (theme === 'dark' ? 'border-transparent hover:bg-[#1C2128]' : 'border-transparent hover:bg-slate-200/60')
                    }`}>
                      <button onClick={() => { setActiveManageTab('ADSETS'); localStorage.setItem('activeManageTab', 'ADSETS'); }} className="flex items-center gap-1.5 cursor-pointer">
                        <span className="text-indigo-500 font-bold">⊞</span> 
                        <span>
                          Ad sets
                          {selectedAdSets.filter(id => adsetsList.some(a => a.id === id)).length === 0 && adsetsList.length > 0 && ` (${adsetsList.length})`}
                        </span>
                      </button>
                      {selectedAdSets.filter(id => adsetsList.some(a => a.id === id)).length > 0 && (
                        <span className="ml-1 px-2 py-0.5 bg-indigo-600 text-white rounded-full text-[11px] font-bold">
                          {selectedAdSets.filter(id => adsetsList.some(a => a.id === id)).length} selected
                        </span>
                      )}
                    </div>

                    {/* Tab: Ads (បញ្ចូល AI Audit ទៅក្នុងនេះតែមួយ) */}
                    <div className={`flex items-center gap-2 px-3 py-2 border-t border-l border-r rounded-t-md transition cursor-pointer shrink-0 ${
                      activeManageTab === 'ADS' 
                        ? (theme === 'dark' ? 'bg-[#0D1117] border-slate-700 border-b-[#0D1117] font-bold text-white -mb-[1px] shadow-sm' : 'bg-white border-slate-300 border-b-white font-bold text-slate-900 -mb-[1px] shadow-sm') 
                        : (theme === 'dark' ? 'border-transparent hover:bg-[#1C2128]' : 'border-transparent hover:bg-slate-200/60')
                    }`}>
                      <button onClick={() => { setActiveManageTab('ADS'); localStorage.setItem('activeManageTab', 'ADS'); }} className="flex items-center gap-1.5 cursor-pointer">
                        <span className="text-sky-500 font-bold">📄</span> 
                        <span>
                          Ads
                          {selectedAds.filter(id => adsList.some(a => a.id === id)).length === 0 && adsList.length > 0 && ` (${adsList.length})`}
                        </span>
                      </button>

                      {selectedAds.filter(id => adsList.some(a => a.id === id)).length > 0 && (
                        <span className="px-2 py-0.5 bg-sky-600 text-white rounded-full text-[11px] font-bold">
                          {selectedAds.filter(id => adsList.some(a => a.id === id)).length} selected
                        </span>
                      )}

                      {/* ខណ្ឌបន្ទាត់បញ្ឈរតូចមួយ ដើម្បីឱ្យមើលទៅស្អាត */}
                      <div className="w-px h-4 bg-slate-300 dark:bg-slate-600 mx-0.5"></div>

                      {/* ប៊ូតុង AI Audit ស្ថិតក្នុងប្រអប់ Tab Ads តែមួយ */}
                      <button 
                        type="button"
                        onClick={(e) => { 
                          e.stopPropagation(); 
                          setActiveManageTab('ADS'); 
                          localStorage.setItem('activeManageTab', 'ADS'); 
                        }}
                        className="btn-futuristic-indigo btn-shimmer inline-flex items-center gap-1 px-3 py-1 text-white font-bold rounded-lg text-[11px] shadow-sm cursor-pointer"
                      >
                        <span className="relative z-10 flex items-center gap-1">
                          <span>✨</span> <span>AI Audit</span>
                        </span>
                      </button>
                    </div>

                  </div>

                  {/* ផ្នែកខាងស្តាំ៖ Columns និង Breakdown */}
                  <div className="hidden sm:flex gap-2 pb-1.5 w-full sm:w-auto justify-end">
                    <button className={`flex items-center gap-1.5 border px-2.5 py-1 rounded text-[12px] font-semibold shadow-xs cursor-pointer ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-slate-200 hover:bg-[#4E4F50]' : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'}`}>Columns: Performance ▼</button>
                    <button className={`flex items-center gap-1.5 border px-2.5 py-1 rounded text-[12px] font-semibold shadow-xs cursor-pointer ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-slate-200 hover:bg-[#4E4F50]' : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'}`}>Breakdown ▼</button>
                  </div>

                </div>


                {/* 2. សម្រាប់ MOBILE APP (ទម្រង់ Grid ៣ ស្មើគ្នា ដាច់ដោយឡែកពី Website) */}
                <div className={`sticky top-[118px] md:top-[74px] z-30 px-3 pt-2 border-b grid md:hidden grid-cols-3 gap-2 text-[13px] select-none transition-colors shadow-sm ${
                  theme === 'dark' ? 'bg-[#0B0F17] border-slate-700 text-slate-300' : 'bg-[#F5F6F8] border-slate-200 text-slate-700'
                }`}>
                  
                  {/* Mobile Tab: Campaigns */}
                  <div className={`flex items-center justify-center gap-1 px-1 py-2 border-t border-l border-r rounded-t-md transition cursor-pointer text-center ${
                    activeManageTab === 'CAMPAIGNS' 
                      ? (theme === 'dark' ? 'bg-[#0D1117] border-slate-700 border-b-[#0D1117] font-bold text-white -mb-[1px] shadow-sm' : 'bg-white border-slate-300 border-b-white font-bold text-slate-900 -mb-[1px] shadow-sm') 
                      : (theme === 'dark' ? 'border-transparent hover:bg-[#1C2128]' : 'border-transparent hover:bg-slate-200/60')
                  }`}>
                    <button onClick={() => { setActiveManageTab('CAMPAIGNS'); localStorage.setItem('activeManageTab', 'CAMPAIGNS'); }} className="flex items-center justify-center gap-1 cursor-pointer truncate w-full text-[12px]">
                      <span className="text-blue-500 font-bold shrink-0">📁</span> 
                      <span className="truncate">Campaigns</span>
                    </button>
                  </div>

                  {/* Mobile Tab: Ad sets */}
                  <div className={`flex items-center justify-center gap-1 px-1 py-2 border-t border-l border-r rounded-t-md transition cursor-pointer text-center ${
                    activeManageTab === 'ADSETS' 
                      ? (theme === 'dark' ? 'bg-[#0D1117] border-slate-700 border-b-[#0D1117] font-bold text-white -mb-[1px] shadow-sm' : 'bg-white border-slate-300 border-b-white font-bold text-slate-900 -mb-[1px] shadow-sm') 
                      : (theme === 'dark' ? 'border-transparent hover:bg-[#1C2128]' : 'border-transparent hover:bg-slate-200/60')
                  }`}>
                    <button onClick={() => { setActiveManageTab('ADSETS'); localStorage.setItem('activeManageTab', 'ADSETS'); }} className="flex items-center justify-center gap-1 cursor-pointer truncate w-full text-[12px]">
                      <span className="text-indigo-500 font-bold shrink-0">⊞</span> 
                      <span className="truncate">Ad sets</span>
                    </button>
                  </div>

                  {/* Mobile Tab: Ads AI */}
                  <div className={`flex items-center justify-center gap-1 px-1 py-2 border-t border-l border-r rounded-t-md transition cursor-pointer text-center ${
                    activeManageTab === 'ADS' 
                      ? (theme === 'dark' ? 'bg-[#0D1117] border-slate-700 border-b-[#0D1117] font-bold text-white -mb-[1px] shadow-sm' : 'bg-white border-slate-300 border-b-white font-bold text-slate-900 -mb-[1px] shadow-sm') 
                      : (theme === 'dark' ? 'border-transparent hover:bg-[#1C2128]' : 'border-transparent hover:bg-slate-200/60')
                  }`}>
                    <button onClick={() => { setActiveManageTab('ADS'); localStorage.setItem('activeManageTab', 'ADS'); }} className="flex items-center justify-center gap-1 cursor-pointer truncate w-full text-[12px]">
                      <span className="text-purple-600 font-bold shrink-0">✨</span> 
                      <span className="truncate">Ads <span className="text-purple-600 font-extrabold text-[11px]">AI</span></span>
                    </button>
                  </div>

                </div>

                {/* 🌟 តារាងទិន្នន័យ (មានរុំដោយ overflow-x-auto ធានាមិនបែកប្លង់ទូរសព្ទ) */}
                <div className={`flex-1 overflow-x-auto relative transition-colors h-[500px] lg:h-[calc(100vh-230px)] custom-scrollbar ${theme === 'dark' ? 'bg-[#0D1117]' : 'bg-white'}`}>
                  {loadingCampaigns && (
                    <div className={`absolute inset-0 flex flex-col items-center justify-center z-30 ${theme === 'dark' ? 'bg-[#0D1117]/80' : 'bg-white/80'}`}>
                      <div className="w-8 h-8 border-4 border-[#1877F2]/20 border-t-[#1877F2] rounded-full animate-spin mb-4"></div>
                      <p className={`font-bold text-[13px] ${theme === 'dark' ? 'text-slate-300' : 'text-slate-600'}`}>Loading data...</p>
                    </div>
                  )}
                {/* ========================================================= */}
                {/* 1. TABLE: CAMPAIGNS */}
                {/* ========================================================= */}
                {activeManageTab === 'CAMPAIGNS' && (
                <div className="w-full h-full flex flex-col justify-between min-w-full">
                  <div className="w-full overflow-x-auto flex-1 custom-scrollbar">
                    <table className="w-full text-left border-collapse min-w-[1650px]">
                      <thead className={`sticky top-0 z-20 shadow-[0_1px_0_0_rgba(0,0,0,0.1)] ${theme === 'dark' ? 'bg-[#0B0F17] text-slate-400' : 'bg-[#F5F6F8] text-[#65676B]'}`}>
                        <tr className="text-[12px]">
                          <th className={`p-3 border-r w-10 text-center ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>
                            <input 
                              type="checkbox" 
                              onChange={(e) => {
                                if (e.target.checked) setSelectedCampaigns(campaignsList.map(c => c.id));
                                else setSelectedCampaigns([]);
                              }}
                              checked={campaignsList.length > 0 && selectedCampaigns.length === campaignsList.length}
                              className={`w-3.5 h-3.5 rounded cursor-pointer accent-[#1877F2] ${theme === 'dark' ? 'border-slate-600' : 'border-slate-300'}`} 
                            />
                          </th>
                          <th className={`p-3 border-r w-16 text-center font-bold ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>Off / On</th>
                          <th onClick={() => handleSort('name')} className={`p-3 border-r min-w-[280px] font-bold cursor-pointer transition select-none ${theme === 'dark' ? 'border-slate-700 bg-[#1C2128] hover:bg-[#4E4F50] text-slate-200' : 'border-slate-200 bg-[#ECEEF2] hover:bg-[#DEE1E6] text-slate-800'}`}>
                            <div className="flex items-center justify-between"><span>Campaign</span><span>{sortField === 'name' ? (sortDirection === 'asc' ? '↑' : '↓') : '↕'}</span></div>
                          </th>
                          <th onClick={() => handleSort('status')} className={`p-3 border-r min-w-[120px] font-bold cursor-pointer select-none ${theme === 'dark' ? 'border-slate-700 hover:bg-[#1C2128]' : 'border-slate-200 hover:bg-slate-200'}`}>
                            <div className="flex items-center justify-between"><span>Delivery</span><span>{sortField === 'status' ? (sortDirection === 'asc' ? '↑' : '↓') : '↕'}</span></div>
                          </th>
                          <th className={`p-3 border-r min-w-[140px] font-bold ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>Actions</th>
                          <th onClick={() => handleSort('results')} className={`p-3 border-r min-w-[150px] font-bold cursor-pointer select-none ${theme === 'dark' ? 'border-slate-700 hover:bg-[#1C2128]' : 'border-slate-200 hover:bg-slate-200'}`}>
                            <div className="flex items-center justify-between"><span>Results</span><span>{sortField === 'results' ? (sortDirection === 'asc' ? '↑' : '↓') : '↕'}</span></div>
                          </th>
                          <th className={`p-3 border-r min-w-[120px] font-bold ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>Cost per result</th>
                          
                          {/* 🌟 ជួរឈរថ្មី៖ បង្ហាញការវាយតម្លៃ AI លើកម្រិត CPA */}
                          <th className={`p-3 border-r min-w-[150px] font-bold text-blue-600 dark:text-blue-400 ${theme === 'dark' ? 'border-slate-700 bg-blue-950/20' : 'border-slate-200 bg-blue-50/50'}`}>
                            ការវាយតម្លៃ AI (CPA)
                          </th>

                          <th onClick={() => handleSort('budget')} className={`p-3 border-r min-w-[100px] font-bold cursor-pointer select-none ${theme === 'dark' ? 'border-slate-700 hover:bg-[#1C2128]' : 'border-slate-200 hover:bg-slate-200'}`}>
                            <div className="flex items-center justify-between"><span>Budget</span><span>{sortField === 'budget' ? (sortDirection === 'asc' ? '↑' : '↓') : '↕'}</span></div>
                          </th>
                          <th onClick={() => handleSort('spend')} className={`p-3 border-r min-w-[120px] font-bold cursor-pointer transition ${theme === 'dark' ? 'border-slate-700 bg-[#1C2128] hover:bg-[#4E4F50] text-slate-200' : 'border-slate-200 bg-slate-100 hover:bg-slate-200 text-slate-900'}`}>
                            <div className="flex items-center justify-between"><span>Amount spent</span><span>{sortField === 'spend' ? (sortDirection === 'asc' ? '↑' : '↓') : '↕'}</span></div>
                          </th>
                          <th onClick={() => handleSort('impressions')} className={`p-3 border-r min-w-[100px] font-bold cursor-pointer select-none ${theme === 'dark' ? 'border-slate-700 hover:bg-[#1C2128]' : 'border-slate-200 hover:bg-slate-200'}`}>
                            <div className="flex items-center justify-between"><span>Impressions</span><span>{sortField === 'impressions' ? (sortDirection === 'asc' ? '↑' : '↓') : '↕'}</span></div>
                          </th>
                          <th onClick={() => handleSort('reach')} className={`p-3 border-r min-w-[100px] font-bold cursor-pointer select-none ${theme === 'dark' ? 'border-slate-700 hover:bg-[#1C2128]' : 'border-slate-200 hover:bg-slate-200'}`}>
                            <div className="flex items-center justify-between"><span>Reach</span><span>{sortField === 'reach' ? (sortDirection === 'asc' ? '↑' : '↓') : '↕'}</span></div>
                          </th>
                          <th className="p-3 min-w-[100px] font-bold">Ends</th>
                        </tr>
                      </thead>
                      <tbody className={`text-[13px] ${theme === 'dark' ? 'text-slate-300' : 'text-[#050505]'}`}>
                        {campaignsList.length === 0 && !loadingCampaigns ? (
                          <tr>
                            <td colSpan={13} className={`p-10 text-center font-medium ${theme === 'dark' ? 'bg-[#0D1117] text-slate-500' : 'bg-slate-50 text-slate-500'}`}>No campaigns found.</td>
                          </tr>
                        ) : (
                          campaignsList.map((c) => {
                            const ins = getInsights(c);
                            const results = getResults(ins, c.objective); 
                            const spend = ins ? ins.spend : null;
                            const cpa = (results !== "-" && spend && Number(results) > 0) ? (Number(spend) / Number(results)) : null;
                            const isSelected = selectedCampaigns.includes(c.id);
                            const isHighlighted = highlightedCampaignId === String(c.id);

                            return (
                              <tr
                                key={c.id}
                                id={`campaign-row-${c.id}`}
                                className={`border-b transition-all duration-300 group min-h-[48px] ${
                                  isHighlighted
                                    ? 'bg-amber-100/90 dark:bg-amber-900/40 ring-2 ring-inset ring-amber-400 shadow-[0_0_16px_rgba(245,158,11,0.35)]'
                                    : theme === 'dark'
                                    ? (isSelected ? 'bg-blue-900/30 border-slate-700' : 'border-slate-700 hover:bg-[#1C2128]')
                                    : (isSelected ? 'bg-[#EBF5FF] border-slate-200' : 'border-slate-200 hover:bg-[#F0F2F5]')
                                }`}
                              >
                                <td className={`p-3 border-r text-center align-middle w-10 ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>
                                  <input 
                                    type="checkbox" 
                                    checked={selectedCampaigns.includes(c.id)}
                                    onChange={(e) => {
                                      if (e.target.checked) {
                                        setSelectedCampaigns([...selectedCampaigns, c.id]);
                                      } else {
                                        setSelectedCampaigns(selectedCampaigns.filter(id => id !== c.id));
                                      }
                                    }}
                                    className="w-3.5 h-3.5 rounded border-slate-300 cursor-pointer accent-[#1877F2]" 
                                  />
                                </td>
                                
                                <td className={`p-3 border-r text-center align-middle w-16 ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>
                                  <div onClick={() => handleToggleStatus(c.id, c.status)} className={`w-8 h-4 rounded-full mx-auto relative cursor-pointer ${c.status === 'ACTIVE' ? 'bg-[#1877F2]' : 'bg-[#BCC0C4]'}`}>
                                    <div className={`w-3.5 h-3.5 bg-white rounded-full absolute top-[1px] shadow-xs transition-all ${c.status === 'ACTIVE' ? 'right-[2px]' : 'left-[2px]'}`}></div>
                                  </div>
                                </td>

                                {/* Campaign Name & Quick Edit */}
                                <td className={`p-3 border-r align-middle min-w-[280px] ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>
                                  {editingCampaignNameId === c.id ? (
                                    <div className="flex items-center gap-1">
                                      <input 
                                        type="text" 
                                        defaultValue={c.name}
                                        id={`campNameInput_${c.id}`}
                                        className="w-full px-2 py-1 text-xs border rounded font-bold text-blue-600 bg-white dark:bg-[#1C2128] outline-none"
                                        autoFocus
                                      />
                                      <button 
                                        onClick={async () => {
                                          const val = (document.getElementById(`campNameInput_${c.id}`) as HTMLInputElement)?.value;
                                          if (!val) return;
                                          try {
                                            const token = isFbConnected ? 'server' : '';
                                            const res = await authFetch('/api/campaigns', {
                                              method: 'POST',
                                              headers: { 'Content-Type': 'application/json' },
                                              body: JSON.stringify({ campaignId: c.id, name: val, access_token: token })
                                            });
                                            const data = await res.json();
                                            if (data.success) {
                                              showToast("✅ បានកែប្រែឈ្មោះ Campaign ដោយជោគជ័យ!", "success");
                                              setEditingCampaignNameId(null);
                                              fetchCampaigns();
                                            } else {
                                              alert("❌ បរាជ័យ: " + data.error);
                                            }
                                          } catch(err: any) {
                                            alert("❌ Error: " + err.message);
                                          }
                                        }}
                                        className="text-white bg-emerald-600 px-1.5 py-1 rounded text-[10px] font-bold cursor-pointer"
                                      >
                                        ✓
                                      </button>
                                      <button 
                                        onClick={() => setEditingCampaignNameId(null)}
                                        className="text-slate-500 hover:text-red-500 px-1 text-xs font-bold cursor-pointer"
                                      >
                                        ✕
                                      </button>
                                    </div>
                                  ) : (
                                    <div className="flex flex-col">
                                      <span 
                                        onClick={() => {
                                          setSelectedCampaigns([c.id]);
                                          setActiveManageTab('ADSETS');
                                          localStorage.setItem('activeManageTab', 'ADSETS');
                                        }} 
                                        className="text-[#1877F2] font-semibold cursor-pointer hover:underline truncate max-w-[260px] block"
                                      >
                                        {c.name}
                                      </span>
                                      
                                      {/* 🌟 ប៊ូតុងបង្ហាញជាប់នៅខាងក្រោមឈ្មោះ ស្អាតដូចក្នុងរូប */}
                                      <div className="flex items-center gap-1.5 text-[12px] font-medium mt-1">
                                        <span onClick={() => setEditingCampaignNameId(c.id)} className="text-[#1877F2] hover:underline cursor-pointer">Edit</span>
                                        <span className="text-slate-400">|</span>
                                        <span onClick={() => { setSelectedCampaigns([c.id]); handleDuplicate(); }} className="text-[#1877F2] hover:underline cursor-pointer">Duplicate</span>
                                        <span className="text-slate-400">|</span>
                                        <span 
                                          onClick={() => {
                                            setItemToDeleteData({
                                              id: c.id,
                                              name: c.name || 'Campaign',
                                              type: 'CAMPAIGN',
                                              typeLabel: 'Campaign',
                                              items: [{ id: c.id, name: c.name || 'Campaign' }]
                                            });
                                            setIsCustomDeleteModalOpen(true);
                                          }} 
                                          className="text-[#1877F2] hover:underline cursor-pointer font-medium"
                                        >
                                          Delete
                                        </span>
                                      </div>
                                    </div>
                                  )}
                                </td>

                                {/* Delivery (បង្ហាញស្ថានភាពពិតពី Ad ខាងក្នុង: In review / Processing / Active / Paused) */}
                                <td className={`p-3 border-r align-middle ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>
                                  {renderDeliveryBadge(resolveCampaignDeliveryStatus(c, adsList))}
                                </td>

                                <td className={`p-3 border-r align-middle min-w-[140px] ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>
                                  <span className={`text-[11px] border px-2 py-0.5 rounded-full font-medium ${theme === 'dark' ? 'bg-[#0B0F17] text-slate-400 border-slate-600' : 'bg-slate-100 text-slate-600 border-slate-200'}`}>2 recommendations</span>
                                </td>

                                <td className={`p-3 border-r text-right align-middle min-w-[150px] ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>
                                  <div className="font-black text-slate-900 dark:text-white tabular-nums tracking-tight text-[13px]">{results === "-" ? "-" : formatNumber(results)}</div>
                                  <div className="text-[10px] text-slate-500 uppercase mt-0.5">{c.objective === 'OUTCOME_ENGAGEMENT' ? 'Messaging Conversations' : 'Results'}</div>
                                </td>

                                <td className={`p-3 border-r text-right align-middle min-w-[120px] ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>
                                  <div className="font-black text-slate-900 dark:text-white tabular-nums tracking-tight text-[13px]">{cpa ? "$" + cpa.toFixed(2) : "-"}</div>
                                  <div className="text-[10px] text-slate-500 uppercase mt-0.5">Per Conversation</div>
                                </td>

                                <td className={`p-3 border-r align-middle min-w-[150px] ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>
                                  {cpa !== null ? getCpaBadge(cpa) : <span className="text-slate-400 text-xs">-</span>}
                                </td>

                                {/* Budget */}
                                <td className={`p-3 border-r text-right align-middle text-slate-500 relative group/budget ${theme === 'dark' ? 'border-slate-700 text-slate-300' : 'border-slate-200 text-slate-700'}`}>
                                  {editingBudgetId === c.id ? (
                                    <div className="flex items-center justify-end gap-1">
                                      <input 
                                        type="number" 
                                        step="0.5"
                                        defaultValue={c.daily_budget ? Number(c.daily_budget)/100 : (c.lifetime_budget ? Number(c.lifetime_budget)/100 : 5)}
                                        id={`budgetInput_${c.id}`}
                                        className="w-20 px-2 py-1 text-xs border rounded font-bold text-emerald-500 bg-white dark:bg-[#1C2128] outline-none"
                                        autoFocus
                                      />
                                      <button 
                                        onClick={async () => {
                                          const val = (document.getElementById(`budgetInput_${c.id}`) as HTMLInputElement)?.value;
                                          if (!val) return;
                                          try {
                                            const token = isFbConnected ? 'server' : '';
                                            const res = await authFetch('/api/campaigns', {
                                              method: 'POST',
                                              headers: { 'Content-Type': 'application/json' },
                                              body: JSON.stringify({ campaignId: c.id, budget: val, access_token: token })
                                            });
                                            const data = await res.json();
                                            if (data.success) {
                                              showToast("✅ បានកែប្រែថវិកា Campaign ដោយជោគជ័យ!", "success");
                                              setEditingBudgetId(null);
                                              fetchCampaigns();
                                            } else {
                                              alert("❌ បរាជ័យ: " + data.error);
                                            }
                                          } catch(err: any) {
                                            alert("❌ Error: " + err.message);
                                          }
                                        }}
                                        className="text-white bg-emerald-600 px-1.5 py-1 rounded text-[10px] font-bold cursor-pointer"
                                      >
                                        ✓
                                      </button>
                                      <button 
                                        onClick={() => setEditingBudgetId(null)}
                                        className="text-slate-500 hover:text-red-500 px-1 text-xs font-bold cursor-pointer"
                                      >
                                        ✕
                                      </button>
                                    </div>
                                  ) : (
                                    <div className="flex items-center justify-end gap-2">
                                      <div>
                                        {c.daily_budget ? (
                                          <><div className="font-black text-slate-900 dark:text-white tabular-nums tracking-tight text-[13px]">{formatCurrency(c.daily_budget)}</div><div className="text-[10px] uppercase text-slate-400">Daily</div></>
                                        ) : c.lifetime_budget ? (
                                          <><div className="font-black text-slate-900 dark:text-white tabular-nums tracking-tight text-[13px]">{formatCurrency(c.lifetime_budget)}</div><div className="text-[10px] uppercase text-slate-400">Lifetime</div></>
                                        ) : (
                                          <div className="text-[11px] text-slate-400 italic">Using ad set budget</div>
                                        )}
                                      </div>
                                      {/* 🌟 ដក opacity-0 ចេញ ជំនួសដោយ opacity-100 md:opacity-0 ដើម្បីឱ្យវាបង្ហាញជាប់លើ Mobile */}
                                      <button 
                                        onClick={() => setEditingBudgetId(c.id)}
                                        className="opacity-100 md:opacity-0 md:group-hover/budget:opacity-100 transition-opacity p-1 text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded cursor-pointer"
                                        title="Quick Edit Budget"
                                      >
                                        ✏️
                                      </button>
                                    </div>
                                  )}
                                </td>

                                <td className={`p-3 border-r text-right font-black align-middle min-w-[120px] tabular-nums tracking-tight text-[13px] ${theme === 'dark' ? 'border-slate-700 bg-rose-950/20 text-rose-400' : 'border-slate-200 bg-rose-50/40 text-rose-600'}`}>
                                  {spend ? "$" + Number(spend).toFixed(2) : "$0.00"}
                                </td>

                                <td className={`p-3 border-r text-right align-middle min-w-[100px] ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>{formatNumber(ins?.impressions)}</td>
                                <td className={`p-3 border-r text-right align-middle min-w-[100px] ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>{formatNumber(ins?.reach)}</td>
                                
                                {/* 🌟 Ends Column (Inline Quick Edit សម្រាប់ Campaigns - ប្រើ State ផ្ទាល់ ធានាដេញចាប់តម្លៃបាន ១០០%) */}
                                <td className={`p-3 border-r text-left align-middle text-slate-500 relative group/campend ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>
                                  {editingAdSetEndTimeId === c.id ? (
                                    <div className="flex items-center gap-1">
                                      <input 
                                        type="datetime-local" 
                                        defaultValue={c.stop_time ? new Date(c.stop_time).toISOString().slice(0, 16) : ''}
                                        id={`campEndTimeInput_${c.id}`}
                                        onChange={(e) => {
                                          // រក្សាទុកតម្លៃដែលបានជ្រើសរើសចូលក្នុង Element ផ្ទាល់ដើម្បីងាយស្រួលទាញយក
                                          (e.target as HTMLInputElement).setAttribute('data-val', e.target.value);
                                        }}
                                        className="px-2 py-1 text-xs border rounded font-bold text-emerald-500 bg-white dark:bg-[#1C2128] outline-none"
                                        autoFocus
                                      />
                                      <button 
                                        type="button"
                                        onClick={async (e) => {
                                          // 🌟 ផ្អាកកុំឱ្យព្រឹត្តិការណ៍ចុចរត់ទៅប៉ះពាល់ជួរតារាងផ្សេងទៀត
                                          e.stopPropagation();

                                          const inputEl = document.getElementById(`campEndTimeInput_${c.id}`) as HTMLInputElement;
                                          const val = inputEl ? (inputEl.value || inputEl.getAttribute('data-val')) : '';
                                          
                                          if (!val) {
                                            setCustomAlert({
                                              title: "សេចក្តីជូនដំណឹង",
                                              message: "⚠️ សូមជ្រើសរើសកាលបរិច្ឆេទជាមុនសិន!"
                                            });
                                            return;
                                          }

                                          try {
                                            const token = isFbConnected ? 'server' : '';
                                            const res = await authFetch('/api/campaigns', {
                                              method: 'POST',
                                              headers: { 'Content-Type': 'application/json' },
                                              body: JSON.stringify({ campaignId: c.id, stopTime: val, access_token: token })
                                            });
                                            const data = await res.json();
                                            
                                                if (data.success) {
                                            showToast("✅ បានកែប្រែពេលវេលាបញ្ចប់ Campaign ដោយជោគជ័យ!", "success");
                                            setEditingAdSetEndTimeId(null);
                                            fetchCampaigns();
                                          } else {
                                            // 🌟 បម្លែងសារ Error របស់ Facebook ឱ្យទៅជាភាសាខ្មែរនៅទីនេះផ្ទាល់តែម្ដង
                                            let errMsg = data.error || "មានបញ្ហាកើតឡើង សូមព្យាយាមម្ដងទៀត";
                                            
                                            if (errMsg.includes("too far in the future") || errMsg.includes("one year")) {
                                              errMsg = "⚠️ កាលបរិច្ឆេទបញ្ចប់ (End Date) មិនអាចកំណត់លើសពី ១ ឆ្នាំ ាប់ពីថ្ងៃនេះបានទេ។ សូមជ្រើសរើសថ្ងៃខែឆ្នាំក្រោម ១ ឆ្នាំ។";
                                            } else if (errMsg.includes("The post you selected")) {
                                              errMsg = "⚠️ Post ដែលបានជ្រើសរើសសម្រាប់ការផ្សាយនេះ មិនអាចរកឃើញ ឬគ្មានសិទ្ធិប្រើប្រាស់ទេ។";
                                            }

                                            alert(errMsg);
                                          }
                                          } catch(err: any) {
                                            setCustomAlert({
                                              title: "សេចក្តីជូនដំណឹង",
                                              message: "❌ Error: " + err.message
                                            });
                                          }
                                        }}
                                        className="text-white bg-emerald-600 px-2 py-1 rounded text-xs font-bold cursor-pointer hover:bg-emerald-700 transition"
                                      >
                                        ✓
                                      </button>
                                      <button 
                                        type="button"
                                        onClick={() => setEditingAdSetEndTimeId(null)}
                                        className="text-slate-500 hover:text-red-500 px-1 text-xs font-bold cursor-pointer"
                                      >
                                        ✕
                                      </button>
                                    </div>
                                  ) : (
                                    <div className="flex items-center justify-between gap-2">
                                      <div>
                                        {c.stop_time ? (
                                          <span>{new Date(c.stop_time).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span>
                                        ) : (
                                          <span className="text-slate-500">Ongoing</span>
                                        )}
                                      </div>

                                      {c.stop_time && (
                                        <button 
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setEditingAdSetEndTimeId(c.id);
                                          }}
                                          // 👇 កែប្រែបន្ទាត់នេះ
                                          className="opacity-100 md:opacity-0 md:group-hover/adsetend:opacity-100 transition-opacity p-1 text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded cursor-pointer"
                                          title="Quick Edit End Time"
                                        >
                                          ✏️
                                        </button>
                                      )}
                                    </div>
                                  )}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>


                        {/* 🌟 Footer បូកសរុប (បានតម្រឹមបន្ថែម ១ ជួរឈរ សម្រាប់ CPA Status ឱ្យស្មើគ្នា ១០០%) */}
                        <tfoot className={`sticky bottom-0 z-20 font-bold text-[13px] border-t-2 ${theme === 'dark' ? 'bg-[#0B0F17] border-slate-600 text-white' : 'bg-[#F5F6F8] border-slate-300 text-slate-900'}`}>
                          <tr>
                            <td colSpan={5} className="p-3 border-r border-slate-300 dark:border-slate-700">
                              <div className="flex items-center gap-2">
                                <span className="bg-blue-600 text-white text-[11px] px-2 py-0.5 rounded">Results</span>
                                <span>From {campaignsList.length} campaigns</span>
                              </div>
                            </td>
                            <td className="p-3 border-r text-right border-slate-300 dark:border-slate-700">
                              {formatNumber(campaignsList.reduce((acc, c) => {
                                const res = getResults(getInsights(c), c.objective);
                                return acc + (res !== "-" ? Number(res) : 0);
                              }, 0))}
                            </td>
                            <td className="p-3 border-r text-right border-slate-300 dark:border-slate-700">-</td>
                            <td className="p-3 border-r text-center border-slate-300 dark:border-slate-700">-</td>
                            <td className="p-3 border-r text-right border-slate-300 dark:border-slate-700">
                              {formatCurrency(campaignsList.reduce((acc, c) => {
                                const bgt = c.daily_budget || c.lifetime_budget || 0;
                                return acc + Number(bgt);
                              }, 0))}
                            </td>
                            <td className="p-3 border-r text-right font-black text-blue-600 dark:text-blue-400 border-slate-300 dark:border-slate-700">
                              {formatCurrency(campaignsList.reduce((acc, c) => {
                                const ins = getInsights(c);
                                return acc + (ins?.spend ? Number(ins.spend) : 0);
                              }, 0) * 100)}
                            </td>
                            <td className="p-3 border-r text-right border-slate-300 dark:border-slate-700">
                              {formatNumber(campaignsList.reduce((acc, c) => acc + Number(getInsights(c)?.impressions || 0), 0))}
                            </td>
                            <td className="p-3 border-r text-right border-slate-300 dark:border-slate-700">
                              {formatNumber(campaignsList.reduce((acc, c) => acc + Number(getInsights(c)?.reach || 0), 0))}
                            </td>
                            <td className="p-3">-</td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </div>
                )}

                  {/* ========================================================= */}
                  {/* 2. TABLE: AD SETS */}
                  {/* ========================================================= */}
                  {activeManageTab === 'ADSETS' && (
                  <div className="w-full overflow-x-auto">
                    <table className="w-full text-left border-collapse min-w-[1800px]">
                      <thead className={`sticky top-0 z-20 shadow-[0_1px_0_0_rgba(0,0,0,0.1)] ${theme === 'dark' ? 'bg-[#0B0F17] text-slate-400' : 'bg-[#F5F6F8] text-[#65676B]'}`}>
                        <tr className="text-[12px] uppercase">
                          <th className={`p-3 border-r w-10 text-center ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>
                            <input 
                              type="checkbox" 
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setSelectedAdSets(adsetsList.map(a => a.id));
                                } else {
                                  setSelectedAdSets([]);
                                }
                              }}
                              checked={adsetsList.length > 0 && selectedAdSets.length === adsetsList.length}
                              className="w-3.5 h-3.5 accent-[#1877F2] cursor-pointer" 
                            />
                          </th>
                          <th className={`p-3 border-r w-16 text-center font-bold ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>Off / On</th>
                          <th className={`p-3 border-r min-w-[250px] font-bold ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>Ad set name</th>
                          <th className={`p-3 border-r min-w-[120px] font-bold ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>Delivery</th>
                          <th className={`p-3 border-r min-w-[140px] font-bold text-right ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>Results</th>
                          <th className={`p-3 border-r min-w-[120px] font-bold text-right ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>Cost per result</th>
                          <th className={`p-3 border-r min-w-[120px] font-bold text-right ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>Budget</th>
                          <th className={`p-3 border-r min-w-[120px] font-bold text-right ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>Amount spent</th>
                          <th className={`p-3 border-r min-w-[100px] font-bold text-right ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>Impressions</th>
                          <th className={`p-3 border-r min-w-[100px] font-bold text-right ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>Reach</th>
                          <th className={`p-3 border-r min-w-[130px] font-bold text-right ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>Total messaging...</th>
                          <th className={`p-3 border-r min-w-[130px] font-bold text-right ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>New messaging...</th>
                          <th className={`p-3 border-r min-w-[120px] font-bold text-right ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>Ends</th>
                          <th className={`p-3 border-r min-w-[130px] font-bold text-right ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>Bid strategy</th>
                          <th className="p-3 min-w-[150px] font-bold">Last significant edit</th>
                        </tr>
                      </thead>
                      <tbody className={`text-[13px] ${theme === 'dark' ? 'text-slate-300' : 'text-[#050505]'}`}>
                        {loadingAdsets ? (
                          <tr><td colSpan={15} className="p-10 text-center text-slate-500">កំពុងទាញយកបញ្ជី Ad Sets...</td></tr>
                        ) : adsetsList.length === 0 ? (
                          <tr><td colSpan={15} className="p-10 text-center text-slate-500">រកមិនឃើញ Ad Sets ក្រោម Campaign នេះទេ</td></tr>
                        ) : (
                          adsetsList.map((adset) => {
                            const ins = getInsights(adset);
                            const parentCamp = campaignsList.find(c => c.id === selectedCampaigns[0]);
                            const objective = parentCamp?.objective || 'OUTCOME_ENGAGEMENT';
                            const results = getResults(ins, objective);
                            const spend = ins ? ins.spend : null;
                            const cpa = (results !== "-" && spend && Number(results) > 0) ? (Number(spend) / Number(results)) : null;

                            let totalMsg = "-";
                            let newMsg = "-";
                            if (ins && ins.actions) {
                              const tMsgObj = ins.actions.find((a: any) => a.action_type === 'onsite_conversion.messaging_conversation_started_7d');
                              const nMsgObj = ins.actions.find((a: any) => a.action_type === 'onsite_conversion.messaging_first_reply');
                              if (tMsgObj) totalMsg = tMsgObj.value;
                              if (nMsgObj) newMsg = nMsgObj.value;
                            }

                            const bidStrategy = adset.bid_strategy ? adset.bid_strategy.replace(/_/g, ' ').toLowerCase() : 'Highest volume';
                            const lastEditDate = adset.updated_time ? new Date(adset.updated_time).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '-';
                            const endDate = adset.end_time ? new Date(adset.end_time).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'Ongoing';

                            return (
                              <tr key={adset.id} className={`border-b transition min-h-[48px] ${theme === 'dark' ? (selectedAdSets.includes(adset.id) ? 'bg-blue-900/30 border-slate-700' : 'border-slate-700 hover:bg-[#1C2128]') : (selectedAdSets.includes(adset.id) ? 'bg-[#EBF5FF] border-slate-200' : 'border-slate-200 hover:bg-slate-50')}`}>
                                <td className={`p-3 border-r text-center align-middle ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>
                                  <input 
                                    type="checkbox" 
                                    checked={selectedAdSets.includes(adset.id)}
                                    onChange={(e) => {
                                      if (e.target.checked) {
                                        setSelectedAdSets([...selectedAdSets, adset.id]);
                                      } else {
                                        setSelectedAdSets(selectedAdSets.filter(id => id !== adset.id));
                                      }
                                    }}
                                    className="w-3.5 h-3.5 accent-[#1877F2] cursor-pointer" 
                                  />
                                </td>
                                <td className={`p-3 border-r text-center align-middle ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>
                                  <div 
                                    onClick={async () => {
                                      const newStatus = adset.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE';
                                      
                                      // 1. Update មុខងារបង្ហាញលើ UI ទុកមុនភ្លាមៗឱ្យរហ័ស
                                      setAdsetsList(prev => prev.map(a => a.id === adset.id ? { ...a, status: newStatus, effective_status: newStatus } : a));

                                      try {
                                        const token = isFbConnected ? 'server' : '';
                                        const res = await authFetch('/api/adsets', {
                                          method: 'PUT',
                                          headers: { 'Content-Type': 'application/json' },
                                          body: JSON.stringify({ 
                                            id: adset.id, 
                                            status: newStatus,
                                            access_token: token 
                                          })
                                        });
                                        const data = await res.json();
                                        if (data.success) {
                                          showToast(`✅ បាន${newStatus === 'ACTIVE' ? 'បើក (Active)' : 'បិទ (Paused)'} Ad Set ដោយជោគជ័យ!`, "success");
                                        } else {
                                          alert("❌ បរាជ័យក្នុងការប្ដូរ Status របស់ Ad Set: " + data.error);
                                          fetchAdsets(); // ទាញយកទិន្នន័យដើមមកវិញបើមាន Error
                                        }
                                      } catch (error: any) {
                                        alert("❌ Error: " + error.message);
                                        fetchAdsets();
                                      }
                                    }}
                                    className={`w-8 h-4 rounded-full mx-auto relative cursor-pointer transition-colors ${adset.status === 'ACTIVE' ? 'bg-[#1877F2]' : 'bg-[#BCC0C4]'}`}
                                  >
                                    <div className={`w-3.5 h-3.5 bg-white rounded-full absolute top-[1px] transition-all ${adset.status === 'ACTIVE' ? 'right-[2px]' : 'left-[2px]'}`}></div>
                                  </div>
                                </td>

                                {/* 🌟 ទីតាំងដាក់កូដ Quick Edit Ad Set Name ដ៏ត្រឹមត្រូវ */}
                                  <td className={`p-3 border-r font-semibold text-[#1877F2] relative group/adsetname align-middle min-w-[250px] ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>
                                    {editingAdSetNameId === adset.id ? (
                                      <div className="flex items-center gap-1">
                                        <input 
                                          type="text" 
                                          defaultValue={adset.name}
                                          id={`adsetNameInput_${adset.id}`}
                                          className="w-full px-2 py-1 text-xs border rounded font-bold text-blue-600 bg-white dark:bg-[#1C2128] outline-none"
                                          autoFocus
                                        />
                                        <button 
                                          onClick={async () => {
                                            const val = (document.getElementById(`adsetNameInput_${adset.id}`) as HTMLInputElement)?.value;
                                            if (!val) return;
                                            try {
                                              const token = isFbConnected ? 'server' : '';
                                              const res = await authFetch('/api/adsets', {
                                                method: 'POST',
                                                headers: { 'Content-Type': 'application/json' },
                                                body: JSON.stringify({ adsetId: adset.id, name: val, access_token: token }) 
                                              });
                                              const data = await res.json();
                                              if (data.success) {
                                                showToast("✅ បានកែប្រែឈ្មោះ Ad Set ដោយជោគជ័យ!", "success");
                                                setEditingAdSetNameId(null);
                                                fetchAdsets(); 
                                              } else {
                                                alert("❌ Facebook បដិសេធ: " + data.error);
                                              }
                                            } catch(err: any) {
                                              alert("❌ Error: " + err.message);
                                            }
                                          }}
                                          className="text-white bg-emerald-600 px-1.5 py-1 rounded text-[10px] font-bold cursor-pointer"
                                        >
                                          ✓
                                        </button>
                                        <button 
                                          onClick={() => setEditingAdSetNameId(null)}
                                          className="text-slate-500 hover:text-red-500 px-1 text-xs font-bold cursor-pointer"
                                        >
                                          ✕
                                        </button>
                                      </div>
                                    ) : (
                                      <div className="flex flex-col">
                                        <span className="truncate max-w-[200px] block font-semibold text-slate-800 dark:text-slate-200">{adset.name}</span>
                                        
                                        {/* 🌟 ប៊ូតុងបង្ហាញជាប់នៅខាងក្រោមឈ្មោះ Ad Set */}
                                        <div className="flex items-center gap-1.5 text-[12px] font-medium mt-1">
                                          <span onClick={() => setEditingAdSetNameId(adset.id)} className="text-[#1877F2] hover:underline cursor-pointer">Edit</span>
                                          <span className="text-slate-400">|</span>
                                          <span 
                                            onClick={() => {
                                              // 🌟 កំណត់យក Ad Set ID នេះទុកសម្រាប់ Duplicate Ad Set + បង្កើត Ad ថ្មី
                                              setOriginalAdId(adset.id);
                                              setDuplicateAdName(`${adset.name || 'Ad Set'} - Copy`);
                                              setDuplicatePostId(selectedPost || "");
                                              setIsSingleAdDuplicateModalOpen(true);
                                            }} 
                                            className="text-[#1877F2] hover:underline cursor-pointer"
                                          >
                                            Duplicate
                                          </span>
                                          <span className="text-slate-400">|</span>
                                          <span 
                                            onClick={() => {
                                              setItemToDeleteData({ 
                                                id: adset.id, 
                                                name: adset.name || 'Ad Set', 
                                                type: 'ADSET',
                                                typeLabel: 'Ad Set',
                                                items: [{ id: adset.id, name: adset.name || 'Ad Set' }]
                                              });
                                              setIsCustomDeleteModalOpen(true);
                                            }} 
                                            className="text-[#1877F2] hover:underline cursor-pointer font-medium"
                                          >
                                            Delete
                                          </span>
                                        </div>
                                      </div>
                                    )}
                                  </td>

                                <td className={`p-3 border-r align-middle ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>
                                  {renderDeliveryBadge(adset.effective_status || adset.status)}
                                </td>
                                <td className={`p-3 border-r text-right align-middle min-w-[140px] ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>
                                  <div className="font-black text-slate-900 dark:text-white tabular-nums tracking-tight text-[13px]">{results === "-" ? "-" : formatNumber(results)}</div>
                                  <div className="text-[10px] text-slate-500 uppercase mt-0.5">{objective === 'OUTCOME_ENGAGEMENT' || objective === 'MESSAGES' ? 'Messaging Conversations' : 'Results'}</div>
                                </td>
                                <td className={`p-3 border-r text-right align-middle min-w-[120px] ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>
                                  <div className="font-black text-slate-900 dark:text-white tabular-nums tracking-tight text-[13px]">{cpa ? "$" + cpa.toFixed(2) : "-"}</div>
                                  <div className="text-[10px] text-slate-500 uppercase mt-0.5">Per Result</div>
                                </td>

                                {/* 🌟 Budget (Inline Quick Edit សម្រាប់ Tab Ad Sets) */}
                                <td className={`p-3 border-r text-right align-middle text-slate-500 relative group/adsetbudget ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>
                                {editingAdSetBudgetId === adset.id ? (
                                  <div className="flex items-center justify-end gap-1">
                                    <input 
                                      type="number" 
                                      step="0.5"
                                      defaultValue={adset.daily_budget ? Number(adset.daily_budget)/100 : (adset.lifetime_budget ? Number(adset.lifetime_budget)/100 : 5)}
                                      id={`adsetInput_${adset.id}`}
                                      className="w-20 px-2 py-1 text-xs border rounded font-bold text-emerald-500 bg-white dark:bg-[#1C2128] outline-none"
                                      autoFocus
                                    />
                                    <button 
                                      onClick={async () => {
                                        const val = (document.getElementById(`adsetInput_${adset.id}`) as HTMLInputElement)?.value;
                                        if (!val) return;
                                        try {
                                          const token = isFbConnected ? 'server' : '';
                                          const res = await authFetch('/api/adsets', {
                                            method: 'POST',
                                            headers: { 'Content-Type': 'application/json' },
                                            body: JSON.stringify({ adsetId: adset.id, budget: val, access_token: token })
                                          });
                                          const data = await res.json();
                                          if (data.success) {
                                            showToast("✅ បានកែប្រែថវិកា Ad Set ដោយជោគជ័យ!", "success");
                                            setEditingAdSetBudgetId(null);
                                            fetchAdsets(); 
                                          } else {
                                            alert("❌ បរាជ័យ: " + data.error);
                                          }
                                        } catch(err: any) {
                                          alert("❌ Error: " + err.message);
                                        }
                                      }}
                                      className="text-white bg-emerald-600 px-1.5 py-1 rounded text-[10px] font-bold cursor-pointer"
                                    >
                                      ✓
                                    </button>
                                    <button 
                                      onClick={() => setEditingAdSetBudgetId(null)}
                                      className="text-slate-500 hover:text-red-500 px-1 text-xs font-bold cursor-pointer"
                                    >
                                      ✕
                                    </button>
                                  </div>
                                ) : (
                                  <div className="flex items-center justify-end gap-2">
                                    <div>
                                      {(() => {
                                        if (adset.daily_budget) {
                                          return <div className="font-semibold">${(Number(adset.daily_budget) / 100).toFixed(2)} Daily</div>;
                                        } else if (adset.lifetime_budget) {
                                          return <div className="font-semibold">${(Number(adset.lifetime_budget) / 100).toFixed(2)} Lifetime</div>;
                                        } else {
                                          return <div className="text-[11px] text-slate-500 italic">Using campaign budget</div>;
                                        }
                                      })()}
                                    </div>
                                    {/* 🌟 ដក opacity-0 ចេញ ជំនួសដោយ opacity-100 md:opacity-0 ដើម្បីឱ្យវាបង្ហាញជាប់លើ Mobile */}
                                    <button 
                                      onClick={() => setEditingAdSetBudgetId(adset.id)}
                                      className="opacity-100 md:opacity-0 md:group-hover/adsetbudget:opacity-100 transition-opacity p-1 text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded cursor-pointer"
                                      title="Quick Edit Budget"
                                    >
                                      ✏️
                                    </button>
                                  </div>
                                )}
                                </td>

                                <td className={`p-3 border-r text-right font-black align-middle tabular-nums tracking-tight text-[13px] ${theme === 'dark' ? 'border-slate-700 bg-rose-950/20 text-rose-400' : 'border-slate-200 bg-rose-50/40 text-rose-600'}`}>
                                  ${Number(spend).toFixed(2)}
                                </td>
                                <td className={`p-3 border-r text-right align-middle ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>{formatNumber(ins?.impressions)}</td>
                                <td className={`p-3 border-r text-right align-middle ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>{formatNumber(ins?.reach)}</td>
                                <td className={`p-3 border-r text-right align-middle ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>{totalMsg}</td>
                                <td className={`p-3 border-r text-right align-middle ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>{newMsg}</td>
                                <td className={`p-3 border-r text-[12px] align-middle ${theme === 'dark' ? 'border-slate-700 text-slate-400' : 'border-slate-200 text-slate-600'}`}>{endDate}</td>
                                <td className={`p-3 border-r text-[12px] capitalize align-middle ${theme === 'dark' ? 'border-slate-700 text-slate-400' : 'border-slate-200 text-slate-600'}`}>{bidStrategy}</td>
                                {/* 🌟 Ends Column (Inline Quick Edit សម្រាប់ Ad Sets) */}
                                <td className={`p-3 border-r text-left align-middle text-slate-500 relative group/adsetend ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>
                                  {editingAdSetEndTimeId === adset.id ? (
                                    <div className="flex items-center gap-1">
                                      <input 
                                        type="datetime-local" 
                                        defaultValue={adset.end_time ? new Date(adset.end_time).toISOString().slice(0, 16) : ''}
                                        id={`adsetEndTimeInput_${adset.id}`}
                                        className="px-2 py-1 text-xs border rounded font-bold text-emerald-500 bg-white dark:bg-[#1C2128] outline-none w-[130px]"
                                        autoFocus
                                      />
                                      <button 
                                        onClick={async () => {
                                          const val = (document.getElementById(`adsetEndTimeInput_${adset.id}`) as HTMLInputElement)?.value;
                                          if (!val) return;
                                          try {
                                            const token = isFbConnected ? 'server' : '';
                                            const res = await authFetch('/api/adsets', {
                                              method: 'POST',
                                              headers: { 'Content-Type': 'application/json' },
                                              body: JSON.stringify({ adsetId: adset.id, stopTime: val, access_token: token })
                                            });
                                            const data = await res.json();
                                            if (data.success) {
                                              showToast("✅ បានកែប្រែពេលវេលាបញ្ចប់ដោយជោគជ័យ!", "success");
                                              setEditingAdSetEndTimeId(null);
                                              fetchAdsets(); 
                                            } else {
                                              alert("❌ បរាជ័យ: " + data.error);
                                            }
                                          } catch(err: any) {
                                            alert("❌ Error: " + err.message);
                                          }
                                        }}
                                        className="text-white bg-emerald-600 px-1.5 py-1 rounded text-[10px] font-bold cursor-pointer hover:bg-emerald-700 transition"
                                      >
                                        ✓
                                      </button>
                                      <button 
                                        onClick={() => setEditingAdSetEndTimeId(null)}
                                        className="text-slate-500 hover:text-red-500 px-1 text-xs font-bold cursor-pointer"
                                      >
                                        ✕
                                      </button>
                                    </div>
                                  ) : (
                                    <div className="flex items-center justify-between gap-2">
                                      <div>
                                        {adset.end_time ? (
                                          <div className="flex flex-col text-[11px] leading-tight font-medium text-slate-700 dark:text-slate-300">
                                            <span>{new Date(adset.end_time).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span>
                                          </div>
                                        ) : (
                                          <span className="text-slate-500 text-[11px]">Ongoing</span>
                                        )}
                                      </div>

                                      {/* 🌟 បង្ហាញរូបខ្មៅដៃតែពេលមានថ្ងៃបញ្ចប់ (adset.end_time) ប៉ុណ្ណោះ បើ Ongoing គឺលាក់បាត់ */}
                                      {adset.end_time && (
                                        <button 
                                          onClick={() => setEditingAdSetEndTimeId(adset.id)}
                                          className="opacity-100 md:opacity-0 md:group-hover/adsetend:opacity-100 transition-opacity p-1 text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded cursor-pointer"
                                          title="Quick Edit End Time"
                                        >
                                          ✏️
                                        </button>
                                      )}
                                    </div>
                                  )}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                      
                      {/* 🌟 ដាក់កូដ Total Footer Ad Sets ថ្មីនៅទីនេះ */}
                      <tfoot className={`sticky bottom-0 z-20 font-bold text-[13px] border-t-2 ${theme === 'dark' ? 'bg-[#0B0F17] border-slate-600 text-white' : 'bg-[#F5F6F8] border-slate-300 text-slate-900'}`}>
                        <tr>
                          <td colSpan={4} className="p-3 border-r border-slate-300 dark:border-slate-700">
                            <div className="flex items-center gap-2">
                              <span className="bg-indigo-600 text-white text-[11px] px-2 py-0.5 rounded">Results</span>
                              <span>From {adsetsList.length} ad sets</span>
                            </div>
                          </td>
                          <td className="p-3 border-r text-right border-slate-300 dark:border-slate-700">
                            {formatNumber(adsetsList.reduce((acc, a) => {
                              const parentCamp = campaignsList.find(c => c.id === a.campaign_id) || campaignsList[0];
                              const res = getResults(getInsights(a), parentCamp?.objective || 'OUTCOME_ENGAGEMENT');
                              return acc + (res !== "-" ? Number(res) : 0);
                            }, 0))}
                          </td>
                          <td className="p-3 border-r text-right border-slate-300 dark:border-slate-700">-</td>
                          <td className="p-3 border-r text-right border-slate-300 dark:border-slate-700">
                            {formatCurrency(adsetsList.reduce((acc, a) => acc + Number(a.daily_budget || a.lifetime_budget || 0), 0))}
                          </td>
                          <td className="p-3 border-r text-right font-black text-indigo-600 dark:text-indigo-400 border-slate-300 dark:border-slate-700">
                            {formatCurrency(adsetsList.reduce((acc, a) => acc + (getInsights(a)?.spend ? Number(getInsights(a).spend) : 0), 0) * 100)}
                          </td>
                          <td className="p-3 border-r text-right border-slate-300 dark:border-slate-700">
                            {formatNumber(adsetsList.reduce((acc, a) => acc + Number(getInsights(a)?.impressions || 0), 0))}
                          </td>
                          <td className="p-3 border-r text-right border-slate-300 dark:border-slate-700">
                            {formatNumber(adsetsList.reduce((acc, a) => acc + Number(getInsights(a)?.reach || 0), 0))}
                          </td>
                          <td className="p-3 border-r text-right border-slate-300 dark:border-slate-700">-</td>
                          <td className="p-3 border-r text-right border-slate-300 dark:border-slate-700">-</td>
                          <td className="p-3 border-r text-right border-slate-300 dark:border-slate-700">-</td>
                          <td className="p-3 border-r text-right border-slate-300 dark:border-slate-700">-</td>
                          <td className="p-3">-</td>
                        </tr>
                      </tfoot>

                    </table>
                  </div>
                )}

                  {/* ========================================================= */}
                  {/* 3. TABLE: ADS */}
                  {/* ========================================================= */}
                  {activeManageTab === 'ADS' && (
                    <div className="w-full overflow-x-auto">
                      <table className="w-full text-left border-collapse min-w-[1650px]">
                        <thead className={`sticky top-0 z-20 shadow-[0_1px_0_0_rgba(0,0,0,0.1)] ${theme === 'dark' ? 'bg-[#0B0F17] text-slate-400' : 'bg-[#F5F6F8] text-[#65676B]'}`}>
                          <tr className="text-[12px]">
                            <th className={`p-3 border-r w-10 text-center ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>
                              <input 
                                type="checkbox" 
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setSelectedAds(adsList.map(ad => ad.id));
                                  } else {
                                    setSelectedAds([]);
                                  }
                                }}
                                checked={adsList.length > 0 && selectedAds.length === adsList.length}
                                className="w-3.5 h-3.5 accent-[#1877F2] cursor-pointer" 
                              />
                            </th>
                            <th className={`p-3 border-r w-16 text-center font-bold ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>Off / On</th>
                            <th className={`p-3 border-r min-w-[300px] font-bold ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>Ad name</th>
                            <th className={`p-3 border-r min-w-[120px] font-bold ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>Delivery</th>
                            <th className={`p-3 border-r min-w-[140px] font-bold text-right ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>Results</th>
                            <th className={`p-3 border-r min-w-[120px] font-bold text-right ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>Cost per result</th>
                            
                            <th className={`p-3 border-r min-w-[150px] font-bold text-blue-600 dark:text-blue-400 ${theme === 'dark' ? 'border-slate-700 bg-blue-950/20' : 'border-slate-200 bg-blue-50/50'}`}>
                              ការវាយតម្លៃ AI (CPA)
                            </th>

                            <th className={`p-3 border-r min-w-[120px] font-bold text-right ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>Budget</th>
                            <th className={`p-3 border-r min-w-[120px] font-bold text-right ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>Amount spent</th>
                            <th className={`p-3 border-r min-w-[100px] font-bold text-right ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>Impressions</th>
                            <th className={`p-3 border-r min-w-[100px] font-bold text-right ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>Reach</th>
                            <th className="p-3 min-w-[100px] font-bold">Ends</th>
                          </tr>
                        </thead>
                        <tbody className={`text-[13px] ${theme === 'dark' ? 'text-slate-300' : 'text-[#050505]'}`}>
                          {loadingAds ? (
                            <tr><td colSpan={12} className="p-10 text-center text-slate-500">កំពុងទាញយកបញ្ជី Ads...</td></tr>
                          ) : adsList.length === 0 ? (
                            <tr><td colSpan={12} className="p-10 text-center text-slate-500">រកមិនឃើញ Ads ក្រោម Campaign នេះទេ</td></tr>
                          ) : (
                            adsList.map((ad) => {
                              const ins = ad.insights && ad.insights.data && ad.insights.data.length > 0 ? ad.insights.data[0] : null;
                              
                              const parentCamp = campaignsList.find(c => c.id === (ad.campaign_id || selectedCampaigns[0])) || campaignsList[0];
                              const objective = parentCamp?.objective || 'OUTCOME_ENGAGEMENT';
                              const results = getResults(ins, objective);

                              const spend = ins?.spend || 0;
                              const impressions = ins?.impressions || 0;
                              const reach = ins?.reach || 0;
                              
                              const cpa = (results !== "-" && spend && Number(results) > 0) ? (Number(spend) / Number(results)) : null;
                              const isAdSelected = selectedAds.includes(ad.id);

                              return (
                                <tr key={ad.id} className={`border-b transition min-h-[48px] ${theme === 'dark' ? (isAdSelected ? 'bg-blue-900/30 border-slate-700' : 'border-slate-700 hover:bg-[#1C2128]') : (isAdSelected ? 'bg-[#EBF5FF] border-slate-200' : 'border-slate-200 hover:bg-slate-50')}`}>
                                  
                                  {/* Checkbox */}
                                  <td className={`p-3 border-r text-center align-middle ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>
                                    <input 
                                      type="checkbox" 
                                      checked={isAdSelected}
                                      onChange={(e) => {
                                        if (e.target.checked) {
                                          setSelectedAds([...selectedAds, ad.id]);
                                        } else {
                                          setSelectedAds(selectedAds.filter(id => id !== ad.id));
                                        }
                                      }}
                                      className="w-3.5 h-3.5 accent-[#1877F2] cursor-pointer" 
                                    />
                                  </td>
                                  
                                  {/* Status Toggle */}
                                  <td className={`p-3 border-r text-center align-middle ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>
                                    <div 
                                      onClick={() => handleToggleAdStatus(ad.id, ad.status)}
                                      className={`w-8 h-4 rounded-full mx-auto relative cursor-pointer transition-colors ${ad.status === 'ACTIVE' ? 'bg-[#1877F2]' : 'bg-[#BCC0C4]'}`}
                                    >
                                      <div className={`w-3.5 h-3.5 bg-white rounded-full absolute top-[1px] transition-all ${ad.status === 'ACTIVE' ? 'right-[2px]' : 'left-[2px]'}`}></div>
                                    </div>
                                  </td>

                                  {/* 🌟 ទីតាំង Quick Edit Ad Name & Thumbnail + Preview & Action Buttons */}
                                  <td className={`p-3 border-r align-middle relative group/adname hover:z-[60] min-w-[300px] ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>
                                    {editingAdNameId === ad.id ? (
                                      <div className="flex items-center gap-1">
                                        <input 
                                          type="text" 
                                          defaultValue={ad.name}
                                          id={`adNameInput_${ad.id}`}
                                          className="w-full px-2 py-1 text-xs border rounded font-bold text-blue-600 bg-white dark:bg-[#1C2128] outline-none"
                                          autoFocus
                                        />
                                        <button 
                                          onClick={async () => {
                                            const val = (document.getElementById(`adNameInput_${ad.id}`) as HTMLInputElement)?.value;
                                            if (!val) return;
                                            try {
                                              const token = isFbConnected ? 'server' : '';
                                              const res = await authFetch('/api/ads', {
                                                method: 'PUT',
                                                headers: { 'Content-Type': 'application/json' },
                                                body: JSON.stringify({ id: ad.id, name: val, access_token: token })
                                              });
                                              const data = await res.json();
                                              if (data.success) {
                                                showToast("✅ បានកែប្រែឈ្មោះ Ad ដោយជោគជ័យ!", "success");
                                                setEditingAdNameId(null);
                                                fetchAds();
                                              } else {
                                                alert("❌ បរាជ័យ: " + data.error);
                                              }
                                            } catch(err: any) {
                                              alert("❌ Error: " + err.message);
                                            }
                                          }}
                                          className="text-white bg-emerald-600 px-1.5 py-1 rounded text-[10px] font-bold cursor-pointer"
                                        >
                                          ✓
                                        </button>
                                        <button 
                                          onClick={() => setEditingAdNameId(null)}
                                          className="text-slate-500 hover:text-red-500 px-1 text-xs font-bold cursor-pointer"
                                        >
                                          ✕
                                        </button>
                                      </div>
                                    ) : (
                                      <div className="flex items-center justify-between gap-3">
                                        
                                        {/* 🌟 បន្ថែម onClick ទីនេះដើម្បីអោយ Mobile ចុចបាន */}
                                        <div 
                                          className="relative group/preview flex items-center gap-2.5 min-w-0 cursor-pointer"
                                          onClick={(e) => { 
                                            e.stopPropagation(); 
                                            setActivePreviewAdId(activePreviewAdId === ad.id ? null : ad.id); 
                                          }}
                                        >
                                          <div className="w-10 h-10 rounded bg-slate-800 flex items-center justify-center text-white text-xs overflow-hidden shrink-0 shadow-xs border border-slate-300 dark:border-slate-600">
                                            {ad.creative?.thumbnail_url || ad.creative?.image_url ? (
                                              <img loading="lazy" decoding="async" src={ad.creative.thumbnail_url || ad.creative.image_url} className="w-full h-full object-cover" alt="Ad thumb" />
                                            ) : (
                                              '👟'
                                            )}
                                          </div>

                                          <div className="flex flex-col min-w-0">
                                            <span className="font-semibold text-[#1877F2] hover:underline truncate max-w-[180px]">
                                              {ad.name}
                                            </span>
                                            
                                            <div className="flex items-center gap-1.5 text-[12px] font-medium mt-1">
                                              <span onClick={(e) => { e.stopPropagation(); setEditingAdNameId(ad.id); }} className="text-[#1877F2] hover:underline">Edit</span>
                                              <span className="text-slate-400">|</span>
                                              
                                              <span 
                                                onClick={(e) => {
                                                  e.stopPropagation();
                                                  setOriginalAdId(ad.id);
                                                  setDuplicateAdName(`${ad.name || 'Ad'} - Copy`);
                                                  const creativeId = ad.creative?.effective_object_story_id || ad.creative?.object_story_id;
                                                  if (creativeId) {
                                                    setDuplicatePostId(creativeId);
                                                  }
                                                  setIsSingleAdDuplicateModalOpen(true);
                                                }} 
                                                className="text-[#1877F2] hover:underline"
                                              >
                                                Duplicate
                                              </span>

                                              <span className="text-slate-400">|</span>
                                              <span 
                                                onClick={(e) => {
                                                  e.stopPropagation();
                                                  setItemToDeleteData({ 
                                                    id: ad.id, 
                                                    name: ad.name || 'Ad', 
                                                    type: 'AD',
                                                    typeLabel: 'Ad',
                                                    items: [{ id: ad.id, name: ad.name || 'Ad' }]
                                                  });
                                                  setIsCustomDeleteModalOpen(true);
                                                }} 
                                                className="text-[#1877F2] hover:underline font-medium"
                                              >
                                                Delete
                                              </span>
                                            </div>
                                          </div>

                                          {/* 🚀 Mobile Backdrop Overlay (បង្ហាញពណ៌ខ្មៅព្រិលៗពីក្រោយពេលចុចលើទូរសព្ទ) */}
                                          {activePreviewAdId === ad.id && (
                                            <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-[99999] lg:hidden" onClick={(e) => { e.stopPropagation(); setActivePreviewAdId(null); }}></div>
                                          )}

                                          {/* 🚀 ផ្ទាំង Popover សម្រាប់ Desktop (Hover) និង Mobile (Click) */}
                                          <div 
                                            className={`flex-col w-[340px] rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.5)] border overflow-hidden z-[999999] bg-white dark:bg-[#0D1117] border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white animate-in fade-in zoom-in-95 duration-200 
                                            ${activePreviewAdId === ad.id 
                                              ? 'flex fixed top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 lg:hidden' 
                                              : 'hidden lg:group-hover/preview:flex fixed top-1/2 right-[5%] transform -translate-y-1/2 pointer-events-none'
                                            }`}
                                            onClick={(e) => e.stopPropagation()}
                                          >
                                            
                                            {/* ប៊ូតុងបិទ សម្រាប់ Mobile */}
                                            {activePreviewAdId === ad.id && (
                                              <button onClick={() => setActivePreviewAdId(null)} className="absolute top-2 right-2 w-8 h-8 bg-black/50 hover:bg-red-500 text-white rounded-full flex items-center justify-center font-bold z-[100] lg:hidden transition-colors shadow">
                                                ✕
                                              </button>
                                            )}
                                            
                                            <div className="p-3.5 flex justify-between items-start bg-white dark:bg-[#0D1117]">
                                              <div className="flex items-center gap-2.5">
                                                {selectedPageData?.picture?.data?.url ? (
                                                  <img loading="lazy" decoding="async" src={selectedPageData.picture.data.url} className="w-9 h-9 rounded-full object-cover border border-slate-100 dark:border-slate-600" />
                                                ) : (
                                                  <div className="w-9 h-9 bg-gray-400 rounded-full flex items-center justify-center text-white font-bold">W</div>
                                                )}
                                                <div>
                                                  <div className="font-bold text-[13px] leading-tight text-[#050505] dark:text-white">{selectedPageData?.name || "Page Name"}</div>
                                                  <div className="text-[11px] flex items-center gap-1 text-[#65676B] dark:text-slate-400">Sponsored <span className="text-[5px]">●</span> 🌎</div>
                                                </div>
                                              </div>
                                              <span className="tracking-widest text-[16px] -mt-2 text-[#65676B] dark:text-slate-400">...</span>
                                            </div>

                                            <div className="px-3.5 pb-2 text-[13px] break-words whitespace-normal line-clamp-4 text-[#050505] dark:text-slate-300 bg-white dark:bg-[#0D1117]">
                                              {(() => {
                                                const storyId = ad.creative?.effective_object_story_id || ad.creative?.object_story_id;
                                                const matchedPost = (storyId && typeof posts !== 'undefined') ? posts.find((p: any) => p.id === storyId || (p.id && p.id.endsWith(storyId.split('_').pop() || ''))) : null;
                                                return ad.enriched_post?.message || matchedPost?.message || ad.creative?.body || ad.creative?.object_story_spec?.text || ad.creative?.name || "គ្មានអត្ថបទបង្ហាញ";
                                              })()}
                                            </div>

                                            {/* 3. 🌟 បូមយករូបភាព និងតម្រៀប Auto Grid */}
                                            <div className="w-full bg-slate-100 dark:bg-slate-800 relative overflow-hidden flex flex-col justify-center border-t border-b dark:border-slate-700">
                                              {(() => {
                                                let adImages: string[] = [];
                                                
                                                const childAtts = ad.creative?.object_story_spec?.link_data?.child_attachments || ad.creative?.object_story_spec?.template_data?.link?.child_attachments;
                                                if (childAtts && childAtts.length > 0) {
                                                    adImages = childAtts.map((att: any) => att.image_url || att.picture || att.image_crops?.['100x100']?.[0]?.[0]);
                                                } 
                                                else if (ad.creative?.asset_feed_spec?.images) {
                                                    adImages = ad.creative.asset_feed_spec.images.map((img: any) => img.url);
                                                }

                                                adImages = adImages.filter(Boolean);

                                                if (adImages.length <= 1) {
                                                    const storyId = ad.creative?.effective_object_story_id || ad.creative?.object_story_id;
                                                    let matchedPost = null;
                                                    if (storyId && typeof posts !== 'undefined' && posts.length > 0) {
                                                        matchedPost = posts.find((p: any) => p.id === storyId || (p.id && p.id.endsWith(storyId.split('_').pop() || '')));
                                                    }
                                                    const sourcePost = ad.enriched_post || matchedPost;

                                                    let postImages: string[] = [];
                                                    if (sourcePost?.attachments?.data) {
                                                        for (const att of sourcePost.attachments.data) {
                                                            if (att.subattachments?.data) {
                                                                postImages.push(...att.subattachments.data.map((sub: any) => sub.media?.image?.src));
                                                            } else if (att.media?.image?.src) {
                                                                postImages.push(att.media.image.src);
                                                            }
                                                        }
                                                    }
                                                    postImages = postImages.filter(Boolean);
                                                    
                                                    if (postImages.length > adImages.length) {
                                                        adImages = postImages;
                                                    } else if (adImages.length === 0 && sourcePost?.full_picture) {
                                                        adImages = [sourcePost.full_picture];
                                                    }
                                                }

                                                if (adImages.length === 0) {
                                                    if (ad.creative?.image_url) adImages.push(ad.creative.image_url);
                                                    else if (ad.creative?.object_story_spec?.photo_data?.url) adImages.push(ad.creative.object_story_spec.photo_data.url);
                                                    else if (ad.creative?.object_story_spec?.link_data?.picture) adImages.push(ad.creative.object_story_spec.link_data.picture);
                                                    else if (ad.creative?.thumbnail_url) adImages.push(ad.creative.thumbnail_url);
                                                }

                                                if (adImages.length === 0) {
                                                    return <div className="w-full h-[200px] flex items-center justify-center text-xs text-slate-400">គ្មានរូបភាពបង្ហាញ</div>;
                                                }

                                                if (adImages.length === 1) return <img loading="lazy" decoding="async" src={adImages[0]} className="w-full object-cover max-h-[300px]" alt="Ad Preview" />;
                                                
                                                if (adImages.length === 2) return (
                                                    <div className="grid grid-cols-2 gap-0.5 w-full h-[300px]">
                                                      <img loading="lazy" decoding="async" src={adImages[0]} className="w-full h-full object-cover" alt="Img 1"/>
                                                      <img loading="lazy" decoding="async" src={adImages[1]} className="w-full h-full object-cover" alt="Img 2"/>
                                                    </div>
                                                );

                                                if (adImages.length === 3) return (
                                                    <div className="flex flex-col gap-0.5 w-full h-[300px]">
                                                      <img loading="lazy" decoding="async" src={adImages[0]} className="w-full h-[150px] object-cover" alt="Img 1" />
                                                      <div className="grid grid-cols-2 gap-0.5 h-[148px]">
                                                        <img loading="lazy" decoding="async" src={adImages[1]} className="w-full h-full object-cover" alt="Img 2" />
                                                        <img loading="lazy" decoding="async" src={adImages[2]} className="w-full h-full object-cover" alt="Img 3" />
                                                      </div>
                                                    </div>
                                                );

                                                if (adImages.length >= 4) return (
                                                    <div className="grid grid-cols-2 gap-0.5 w-full h-[300px]">
                                                      <img loading="lazy" decoding="async" src={adImages[0]} className="w-full h-[149px] object-cover" alt="Img 1" />
                                                      <img loading="lazy" decoding="async" src={adImages[1]} className="w-full h-[149px] object-cover" alt="Img 2" />
                                                      <img loading="lazy" decoding="async" src={adImages[2]} className="w-full h-[149px] object-cover" alt="Img 3" />
                                                      <div className="relative w-full h-[149px]">
                                                        <img loading="lazy" decoding="async" src={adImages[3]} className={`w-full h-full object-cover ${adImages.length > 4 ? 'brightness-[0.55]' : ''}`} alt="Img 4" />
                                                        {adImages.length > 4 && (
                                                          <div className="absolute inset-0 flex items-center justify-center text-white font-bold text-3xl drop-shadow-lg">
                                                            +{adImages.length - 3}
                                                          </div>
                                                        )}
                                                      </div>
                                                    </div>
                                                );
                                              })()}
                                            </div>

                                            <div className="px-3.5 py-2.5 flex justify-between items-center bg-[#F0F2F5] dark:bg-[#1C2128]">
                                              <div className="flex flex-col">
                                                <span className="text-[10px] uppercase font-bold text-[#65676B] dark:text-slate-400">CHAT IN MESSENGER</span>
                                                <span className="font-bold text-[14px] text-[#050505] dark:text-white">Send message</span>
                                              </div>
                                              <button type="button" className="px-4 py-1.5 rounded-xl text-[13px] font-bold bg-[#E4E6EB] text-[#050505] dark:bg-[#4E4F50] dark:text-white shadow-sm">Send</button>
                                            </div>

                                            <div className="px-3.5 py-2.5 flex justify-between text-[12px] border-t bg-white border-gray-200 text-[#65676B] dark:bg-[#0D1117] dark:border-slate-700 dark:text-slate-400">
                                              <div className="flex gap-4 font-semibold">
                                                <span>👍 Like</span>
                                                <span>💬 Comment</span>
                                                <span>⤴️ Share</span>
                                              </div>
                                            </div>

                                          </div>
                                        </div>

                                        <button 
                                          type="button"
                                          disabled={auditLoading || !canUseAiAudit}
                                          onClick={(e) => { e.stopPropagation(); handleAiAudit(ad); }}
                                          className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all flex items-center gap-1.5 shadow-sm shrink-0 ${
                                            !canUseAiAudit 
                                              ? 'bg-gray-300 text-gray-500 cursor-not-allowed dark:bg-slate-700 dark:text-slate-400' 
                                              : 'btn-futuristic-indigo btn-shimmer cursor-pointer shadow-indigo-500/25'
                                          }`}
                                          title={!canUseAiAudit ? "អាចប្រើបានម្ដងទៀតនៅថ្ងៃស្អែក" : "វិភាគជាមួយ AI"}
                                        >
                                          <span className="relative z-10 flex items-center gap-1">
                                            <span>✨</span> <span>{!canUseAiAudit ? "AI Audit (រួចរាល់)" : "AI Audit"}</span>
                                          </span>
                                        </button>
                                      </div>
                                    )}
                                  </td>

                                  {/* Delivery ADS */}
                                  <td className={`p-3 border-r align-middle ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>
                                    {renderDeliveryBadge(ad.effective_status || ad.status)}
                                  </td>
                                  
                                  {/* Results */}
                                  <td className={`p-3 border-r text-right align-middle min-w-[140px] ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>
                                    <div className="font-black text-slate-900 dark:text-white tabular-nums tracking-tight text-[13px]">{results === "-" ? "-" : formatNumber(results)}</div>
                                    <div className="text-[10px] text-slate-500 uppercase mt-0.5">Results</div>
                                  </td>

                                  {/* Cost Per Result */}
                                  <td className={`p-3 border-r text-right align-middle min-w-[120px] ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>
                                    <div className="font-black text-slate-900 dark:text-white tabular-nums tracking-tight text-[13px]">{cpa ? "$" + cpa.toFixed(2) : "-"}</div>
                                    <div className="text-[10px] text-slate-500 uppercase mt-0.5">Per Result</div>
                                  </td>

                                  {/* 🌟 AI CPA Badge & Tooltip ៥ កម្រិត */}
                                  <td className={`p-3 border-r align-middle min-w-[150px] ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>
                                    {cpa !== null ? getCpaBadge(cpa) : <span className="text-slate-400 text-xs">-</span>}
                                  </td>

                                  {/* 🌟 Budget (Inline Quick Edit សម្រាប់ Ad / Ad Set) */}
                                  <td className={`p-3 border-r text-right align-middle text-slate-500 relative group/adsetbudget ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>
                                    {editingAdSetBudgetId === ad.id ? (
                                      <div className="flex items-center justify-end gap-1">
                                        <input 
                                          type="number" 
                                          step="0.5"
                                          defaultValue={ad.daily_budget ? Number(ad.daily_budget)/100 : (ad.lifetime_budget ? Number(ad.lifetime_budget)/100 : 5)}
                                          id={`adsetInput_${ad.id}`}
                                          className="w-20 px-2 py-1 text-xs border rounded font-bold text-emerald-500 bg-white dark:bg-[#1C2128] outline-none"
                                          autoFocus
                                        />
                                        <button 
                                          onClick={async () => {
                                            const val = (document.getElementById(`adsetInput_${ad.id}`) as HTMLInputElement)?.value;
                                            if (!val) return;
                                            try {
                                              const token = isFbConnected ? 'server' : '';
                                              // 🌟 ហៅទៅកាន់ API /api/adsets ព្រោះ Budget ស្ថិតនៅកម្រិត Ad Set
                                              const res = await authFetch('/api/adsets', {
                                                method: 'POST',
                                                headers: { 'Content-Type': 'application/json' },
                                                body: JSON.stringify({ adsetId: ad.adset_id || ad.id, budget: val, access_token: token })
                                              });
                                              const data = await res.json();
                                              if (data.success) {
                                                showToast("✅ បានកែប្រែថវិកាដោយជោគជ័យ!", "success");
                                                setEditingAdSetBudgetId(null);
                                                fetchAds(); // ទាញយកទិន្នន័យ Ads មកបង្ហាញឡើងវិញ
                                              } else {
                                                alert("❌ បរាជ័យ: " + data.error);
                                              }
                                            } catch(err: any) {
                                              alert("❌ Error: " + err.message);
                                            }
                                          }}
                                          className="text-white bg-emerald-600 px-1.5 py-1 rounded text-[10px] font-bold cursor-pointer"
                                        >
                                          ✓
                                        </button>
                                        <button 
                                          onClick={() => setEditingAdSetBudgetId(null)}
                                          className="text-slate-500 hover:text-red-500 px-1 text-xs font-bold cursor-pointer"
                                        >
                                          ✕
                                        </button>
                                      </div>
                                    ) : (
                                      <div className="flex items-center justify-end gap-2">
                                        <div>
                                          {(() => {
                                            if (ad.daily_budget) {
                                              return <div className="font-semibold">${(Number(ad.daily_budget) / 100).toFixed(2)} Daily</div>;
                                            } else if (ad.lifetime_budget) {
                                              return <div className="font-semibold">${(Number(ad.lifetime_budget) / 100).toFixed(2)} Lifetime</div>;
                                            } else {
                                              return <div className="text-[11px] text-slate-500 italic">Using campaign budget</div>;
                                            }
                                          })()}
                                        </div>

                                        {/* 🌟 ប្រើ opacity-100 md:opacity-0 ដើម្បីឱ្យរូបខ្មៅដៃបង្ហាញជាប់នៅលើ Mobile ជានិច្ច */}
                                        <button 
                                          onClick={() => setEditingAdSetBudgetId(ad.id)}
                                          className="opacity-100 md:opacity-0 md:group-hover/adsetbudget:opacity-100 transition-opacity p-1 text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded cursor-pointer"
                                          title="Quick Edit Budget"
                                        >
                                          ✏️
                                        </button>
                                      </div>
                                    )}
                                  </td>

                                  {/* Amount Spent */}
                                  <td className={`p-3 border-r text-right font-black align-middle min-w-[120px] tabular-nums tracking-tight text-[13px] ${theme === 'dark' ? 'border-slate-700 bg-rose-950/20 text-rose-400' : 'border-slate-200 bg-rose-50/40 text-rose-600'}`}>
                                    ${Number(spend).toFixed(2)}
                                  </td>

                                  {/* Impressions */}
                                  <td className={`p-3 border-r text-right align-middle ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>{formatNumber(impressions)}</td>

                                  {/* Reach */}
                                  <td className={`p-3 border-r text-right align-middle ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>{formatNumber(reach)}</td>

                                  {/* Ends */}
                                  <td className={`p-3 text-[12px] align-middle min-w-[100px] ${theme === 'dark' ? 'text-slate-400' : 'text-slate-600'}`}>Ongoing</td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      
                      {/* 🌟 ដាក់កូដ Total Footer Ads ថ្មីនៅទីនេះ */}
                      <tfoot className={`sticky bottom-0 z-20 font-bold text-[13px] border-t-2 ${theme === 'dark' ? 'bg-[#0B0F17] border-slate-600 text-white' : 'bg-[#F5F6F8] border-slate-300 text-slate-900'}`}>
                        <tr>
                          <td colSpan={4} className="p-3 border-r border-slate-300 dark:border-slate-700">
                            <div className="flex items-center gap-2">
                              <span className="bg-sky-600 text-white text-[11px] px-2 py-0.5 rounded">Results</span>
                              <span>From {adsList.length} ads</span>
                            </div>
                          </td>
                          <td className="p-3 border-r text-right border-slate-300 dark:border-slate-700">
                            {formatNumber(adsList.reduce((acc, ad) => {
                              const ins = ad.insights && ad.insights.data && ad.insights.data.length > 0 ? ad.insights.data[0] : null;
                              const parentCamp = campaignsList.find(c => c.id === (ad.campaign_id || selectedCampaigns[0])) || campaignsList[0];
                              const res = getResults(ins, parentCamp?.objective || 'OUTCOME_ENGAGEMENT');
                              return acc + (res !== "-" ? Number(res) : 0);
                            }, 0))}
                          </td>
                          <td className="p-3 border-r text-right border-slate-300 dark:border-slate-700">-</td>
                          <td className="p-3 border-r text-center border-slate-300 dark:border-slate-700">-</td>
                          <td className="p-3 border-r text-right border-slate-300 dark:border-slate-700">-</td>
                          <td className="p-3 border-r text-right font-black text-sky-600 dark:text-sky-400 border-slate-300 dark:border-slate-700">
                            {formatCurrency(adsList.reduce((acc, ad) => {
                              const ins = ad.insights && ad.insights.data && ad.insights.data.length > 0 ? ad.insights.data[0] : null;
                              return acc + (ins?.spend ? Number(ins.spend) : 0);
                            }, 0) * 100)}
                          </td>
                          <td className="p-3 border-r text-right border-slate-300 dark:border-slate-700">
                            {formatNumber(adsList.reduce((acc, ad) => {
                              const ins = ad.insights && ad.insights.data && ad.insights.data.length > 0 ? ad.insights.data[0] : null;
                              return acc + Number(ins?.impressions || 0);
                            }, 0))}
                          </td>
                          <td className="p-3 border-r text-right border-slate-300 dark:border-slate-700">
                            {formatNumber(adsList.reduce((acc, ad) => {
                              const ins = ad.insights && ad.insights.data && ad.insights.data.length > 0 ? ad.insights.data[0] : null;
                              return acc + Number(ins?.reach || 0);
                            }, 0))}
                          </td>
                          <td className="p-3">-</td>
                        </tr>
                      </tfoot>

                    </table>
                  </div>
                  )}

                </div>
              </div>
            )}
          
          </div>
        </main>
      </div>

      {/* ============================================== */}
      {/* 🌟 ផ្ទាំង Modal Editor សម្រាប់ Conversations (Facebook 100% Final Full Code) */}
      {/* ============================================== */}
      {isEditingConversations && (
        <div className="fixed inset-0 bg-black/50 z-[100] flex items-center justify-center p-4 lg:p-10 animate-in fade-in duration-200">
          <div className="bg-white rounded-lg shadow-2xl w-full h-full max-w-[1150px] flex flex-col overflow-hidden font-sans">
            
            {/* Modal Header */}
            <div className="p-4 border-b border-[#CED0D4] flex justify-between items-center bg-white shadow-sm z-10">
              <h2 className="font-bold text-[16px] text-[#050505]">Conversations</h2>
              <button type="button" onClick={() => setIsEditingConversations(false)} className="text-[#65676B] hover:text-[#050505] text-[24px] px-2 leading-none">&times;</button>
            </div>

            {/* Modal Body (2 Columns) */}
            <div className="flex flex-1 overflow-hidden bg-white">
              
              {/* Left Panel: Editing Form */}
              <div className="w-1/2 p-6 overflow-y-auto border-r border-[#CED0D4] flex flex-col gap-6 custom-scrollbar">
                
                {/* 1. Greeting Section */}
                <div>
                  <h3 className="font-bold text-[14px] text-[#050505] mb-1">Greeting</h3>
                  <p className="text-[13px] text-[#65676B] mb-3">Welcome people to the conversation after they tap on your ad. <span className="text-[#1877F2] cursor-pointer hover:underline">See tips and examples.</span></p>
                  
                  {/* Greeting Type Dropdown */}
                  <div className="relative w-[180px] mb-4">
                    <select 
                      value={greetingType} 
                      onChange={(e) => setGreetingType(e.target.value)}
                      className="w-full border border-[#CED0D4] rounded-md p-2 outline-none bg-white text-[13px] text-[#050505] cursor-pointer appearance-none focus:border-[#1877F2]"
                    >
                      <option value="text">Text only</option>
                      <option value="image">Text & image</option>
                      <option value="video">Text & video</option>
                    </select>
                    <span className="absolute right-3 top-2.5 text-[#65676B] pointer-events-none text-[12px]">▼</span>
                  </div>

                  {/* Upload Media */}
                  {greetingType !== 'text' && (
                    <div className="mb-4 p-3 bg-[#F0F2F5] border border-[#CED0D4] rounded-md">
                      <label className="block text-xs font-bold text-[#050505] mb-2">Upload {greetingType === 'image' ? 'Image' : 'Video'} for Greeting:</label>
                      <input 
                        type="file" 
                        accept={greetingType === 'image' ? 'image/*' : 'video/*'} 
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) setGreetingMediaUrl(URL.createObjectURL(file));
                        }} 
                        className="text-[13px] text-[#050505] file:mr-4 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:text-[13px] file:font-semibold file:bg-[#E7F3FF] file:text-[#1877F2] hover:file:bg-[#DBE7F2] cursor-pointer"
                      />
                    </div>
                  )}

                  <label className="block text-[12px] font-bold text-[#65676B] mb-1">Text</label>
                  <div className="border border-[#CED0D4] rounded-md relative overflow-hidden focus-within:border-[#1877F2] transition bg-[#F5F6F8]">
                    <textarea 
                      value={msgGreeting} 
                      onChange={(e) => setMsgGreeting(e.target.value)}
                      className="w-full p-3 pr-14 text-[14px] text-[#050505] bg-transparent outline-none min-h-[85px] resize-none"
                    />
                    <div className="absolute right-2 bottom-2 text-[#65676B] flex gap-3 text-[16px]">
                       <span onClick={() => setMsgGreeting(prev => prev + " 😊")} className="cursor-pointer hover:text-[#050505] select-none">☻</span>
                       <span onClick={() => setMsgGreeting(prev => prev + " {{customer_name}}")} className="cursor-pointer hover:text-[#050505] select-none">👤</span>
                    </div>
                  </div>

                  {/* 🌟 មុខងារ Include images from ad (Ad Selection) */}
                  <div className="mt-4 border border-[#CED0D4] rounded-md p-3 bg-white">
                    <label className="flex items-start gap-2 cursor-pointer mb-3">
                      <input 
                        type="checkbox" 
                        checked={includeAdImages} 
                        onChange={(e) => setIncludeAdImages(e.target.checked)}
                        className="mt-0.5 w-4 h-4 text-[#1877F2] border-[#CED0D4] rounded focus:ring-[#1877F2] cursor-pointer" 
                      />
                      <span className="text-[13px] text-[#050505] font-semibold">Include images from your ad and optional automated response <span className="text-[#65676B] font-normal cursor-help" title="Info">ⓘ</span></span>
                    </label>

                    {includeAdImages && (
                      <div className="pl-6 border-l-2 border-[#E4E6EB] ml-2 pb-1">
                        <label className="block font-bold text-[12px] text-[#050505] mb-1">Button <span className="text-[#65676B] font-normal cursor-help">ⓘ</span></label>
                        <div className="relative w-full mb-4">
                          <select 
                            value={adButtonText}
                            onChange={(e) => setAdButtonText(e.target.value)}
                            className="w-full border border-[#CED0D4] rounded-md p-2 outline-none bg-white text-[13px] text-[#050505] cursor-pointer appearance-none focus:border-[#1877F2]"
                          >
                            <option value="Ask for availability">Ask for availability</option>
                            <option value="Learn more">Learn more</option>
                            <option value="Shop now">Shop now</option>
                            <option value="Get offer">Get offer</option>
                          </select>
                          <span className="absolute right-3 top-2.5 text-[#65676B] pointer-events-none text-[12px]">▼</span>
                        </div>

                        <label className="block font-bold text-[12px] text-[#050505] mb-1">Automated Response (Optional)</label>
                        <div className="relative border border-[#CED0D4] rounded-md overflow-hidden focus-within:border-[#1877F2] transition bg-[#F5F6F8]">
                          <textarea 
                            value={adAutoResponse} 
                            onChange={(e) => setAdAutoResponse(e.target.value)}
                            rows={2} 
                            className="w-full p-2.5 pr-14 text-[13px] text-[#050505] bg-transparent outline-none resize-none" 
                          />
                          <div className="absolute right-2 bottom-2 text-[#65676B] flex gap-3 text-[16px]">
                             <span onClick={() => setAdAutoResponse(prev => prev + " 😊")} className="cursor-pointer hover:text-[#050505] select-none">☻</span>
                             <span onClick={() => setAdAutoResponse(prev => prev + " {{customer_name}}")} className="cursor-pointer hover:text-[#050505] select-none">👤</span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* 2. Phone Number Section */}
                <div className="border-t border-[#CED0D4] pt-5">
                  <div className="flex justify-between items-center mb-1">
                    <h3 className="font-bold text-[14px] text-[#050505]">Include phone number</h3>
                    <div onClick={() => setIsPhoneEnabled(!isPhoneEnabled)} className={`w-10 h-5 rounded-full relative cursor-pointer shrink-0 transition-colors ${isPhoneEnabled ? 'bg-[#1877F2]' : 'bg-[#BEC3C9]'}`}>
                       <div className={`w-4 h-4 bg-white rounded-full absolute top-0.5 shadow-sm transition-transform ${isPhoneEnabled ? 'translate-x-5' : 'translate-x-1'}`}></div>
                    </div>
                  </div>
                  <p className="text-[13px] text-[#65676B]">Show your business phone number so that people can call you.</p>
                </div>

                {/* 3. Customer Actions Section */}
                <div className="border-t border-[#CED0D4] pt-5">
                  <h3 className="font-bold text-[14px] text-[#050505] mb-1">Customer actions ⓘ</h3>
                  <p className="text-[13px] text-[#65676B] mb-3">Suggest up to 5 questions or replies for customers to tap, or use a button to send people to your site.</p>
                  
                  {/* Action Dropdown Menu */}
                  <div className="relative w-[240px] mb-4">
                    <div onClick={() => setIsActionDropdownOpen(!isActionDropdownOpen)} className="border border-[#CED0D4] rounded-md p-2.5 flex justify-between items-center cursor-pointer bg-white text-[14px] font-semibold text-[#050505] shadow-sm hover:bg-slate-50 transition">
                      <span>{selectedActionType}</span>
                      <span className={`text-[12px] text-[#65676B] transition-transform duration-200 ${isActionDropdownOpen ? 'rotate-180' : ''}`}>▼</span>
                    </div>
                    {isActionDropdownOpen && (
                      <div className="absolute top-full left-0 mt-1 w-full bg-white border border-[#CED0D4] rounded-md shadow-lg z-20 py-1 overflow-hidden">
                        {['Frequently asked questions', 'Quick replies', 'Buttons'].map((type, idx) => (
                          <div key={idx} onClick={() => { setSelectedActionType(type); setIsActionDropdownOpen(false); }} className="px-3.5 py-2 text-[14px] text-[#050505] hover:bg-[#E7F3FF] hover:text-[#1877F2] cursor-pointer font-medium transition">{type}</div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Questions List */}
                  <div className="flex flex-col gap-4">
                    {msgQuestions.map((q, index) => (
                      <div key={index} className="bg-[#F5F6F8] p-4 rounded-md border border-[#CED0D4] relative group">
                        <button type="button" onClick={() => handleRemoveQuestion(index)} className="absolute right-3 top-3 text-[#65676B] hover:text-[#050505] text-[18px] leading-none">&times;</button>
                        
                        <label className="block font-bold text-[12px] text-[#050505] mb-1">Question #{index + 1}</label>
                        <div className="relative border border-[#CED0D4] rounded-md bg-white overflow-hidden mb-4 focus-within:border-[#1877F2] transition">
                           <input type="text" value={q.q} onChange={(e) => handleQuestionChange(index, e.target.value)} className="w-full p-2 pr-12 text-[14px] text-[#050505] outline-none" placeholder="Add a question..." />
                           <span className="absolute right-3 top-2 text-[#65676B] text-[12px]">{q.q.length}/80</span>
                        </div>
                        
                        <label className="block font-bold text-[12px] text-[#050505] mb-1">Automated response <span className="font-normal text-[#65676B]">· Optional</span></label>
                        <div className="relative border border-[#CED0D4] rounded-md bg-white overflow-hidden mb-4 focus-within:border-[#1877F2] transition">
                           <textarea value={q.a} onChange={(e) => handleAutoResponseChange(index, e.target.value)} rows={2} className="w-full p-2 pr-14 text-[14px] text-[#050505] outline-none resize-none" placeholder="Enter the answer to this question." />
                           <div className="absolute right-2 bottom-2 text-[#65676B] flex gap-3 text-[16px]">
                              <span onClick={() => { const updated = [...msgQuestions]; updated[index].a += " 😊"; setMsgQuestions(updated); }} className="cursor-pointer hover:text-[#050505] select-none">☻</span>
                              <span onClick={() => { const updated = [...msgQuestions]; updated[index].a += " {{customer_name}}"; setMsgQuestions(updated); }} className="cursor-pointer hover:text-[#050505] select-none">👤</span>
                           </div>
                        </div>

                        <label className="block font-bold text-[12px] text-[#050505] mb-1">Attachments <span className="font-normal text-[#65676B]">· Optional</span></label>
                        <div className="relative w-full">
                          <select className="w-full border border-[#CED0D4] rounded-md p-2 outline-none bg-white text-[14px] text-[#050505] cursor-pointer appearance-none focus:border-[#1877F2]">
                            <option>None</option>
                            <option>Image</option>
                            <option>Video</option>
                          </select>
                          <span className="absolute right-3 top-2.5 text-[#65676B] pointer-events-none text-[12px]">▼</span>
                        </div>
                      </div>
                    ))}
                    {msgQuestions.length < 5 && (
                      <button type="button" onClick={handleAddQuestion} className="text-[#1877F2] text-[14px] font-semibold hover:underline flex items-center gap-1 self-start mt-1">+ Add a question</button>
                    )}
                  </div>
                </div>

                {/* 4. Follow-up Message Section */}
                <div className="border-t border-[#CED0D4] pt-5">
                  <div className="flex justify-between items-start mb-2">
                    <div>
                      <h3 className="font-bold text-[14px] text-[#050505]">Follow-up message</h3>
                      <p className="text-[13px] text-[#65676B] pr-6">Follow up with potential high-intent customers who tapped on your ad but haven't sent a message after approximately 1 day.</p>
                    </div>
                    <div onClick={() => setIsFollowUpEnabled(!isFollowUpEnabled)} className={`w-10 h-5 rounded-full relative cursor-pointer shrink-0 transition-colors mt-1 ${isFollowUpEnabled ? 'bg-[#1877F2]' : 'bg-[#BEC3C9]'}`}>
                       <div className={`w-4 h-4 bg-white rounded-full absolute top-0.5 shadow-sm transition-transform ${isFollowUpEnabled ? 'translate-x-5' : 'translate-x-1'}`}></div>
                    </div>
                  </div>
                  
                  {isFollowUpEnabled && (
                    <div className="mt-3 bg-[#F5F6F8] p-4 rounded-md border border-[#CED0D4]">
                       <label className="block font-bold text-[12px] text-[#050505] mb-1">Text</label>
                       <div className="relative border border-[#CED0D4] rounded-md bg-white overflow-hidden focus-within:border-[#1877F2] transition">
                          <textarea value={msgFollowUp} onChange={(e) => setMsgFollowUp(e.target.value)} rows={3} className="w-full p-2 pr-14 text-[14px] text-[#050505] outline-none resize-none" />
                          <div className="absolute right-2 top-2 text-[#65676B] flex gap-3 text-[16px]">
                             <span onClick={() => setMsgFollowUp(prev => prev + " 😊")} className="cursor-pointer hover:text-[#050505] select-none">☻</span>
                             <span onClick={() => setMsgFollowUp(prev => prev + " {{customer_name}}")} className="cursor-pointer hover:text-[#050505] select-none">👤</span>
                          </div>
                       </div>
                    </div>
                  )}
                </div>

                {/* 5. Template Name */}
                <div className="border-t border-[#CED0D4] pt-5 pb-4">
                   <h3 className="font-bold text-[14px] text-[#050505] mb-2">Template name</h3>
                   <div className="relative border border-[#CED0D4] rounded-md bg-white overflow-hidden focus-within:border-[#1877F2] transition">
                      <input type="text" value={msgTemplateName} onChange={(e) => setMsgTemplateName(e.target.value)} className="w-full p-2 pr-12 text-[14px] text-[#050505] outline-none" />
                      <span className="absolute right-3 top-2 text-[#65676B] text-[12px]">{msgTemplateName.length}/80</span>
                   </div>
                </div>

              </div>

              {/* Right Panel: Messenger Live Interactive Preview */}
              <div className="w-1/2 p-6 bg-[#F0F2F5] flex flex-col items-center justify-start relative overflow-y-auto">
                 
                 {/* Mobile Device Frame */}
                 <div className="w-full max-w-[360px] bg-white rounded-2xl shadow-lg overflow-hidden flex flex-col font-sans border border-[#E4E6EB] mt-4">
                    
                    {/* Header */}
                    <div className="px-3 py-2 border-b border-slate-100 flex justify-between items-center bg-white shadow-sm z-10">
                      <div className="flex items-center gap-2.5 min-w-0">
                         <div className="relative shrink-0">
                           {selectedPageData?.picture?.data?.url ? <img loading="lazy" decoding="async" src={selectedPageData.picture.data.url} className="w-8 h-8 rounded-full object-cover border border-slate-100" /> : <div className="w-8 h-8 bg-slate-200 rounded-full"></div>}
                           <div className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-[#31A24C] border-[1.5px] border-white rounded-full"></div>
                         </div>
                         <div className="flex flex-col min-w-0">
                            <span className="font-bold text-[13px] text-[#050505] leading-tight flex items-center gap-1 truncate">
                               {selectedPageData?.name || "Page Name"}
                               <svg className="w-3.5 h-3.5 text-[#1877F2] shrink-0" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"/></svg>
                            </span>
                            <span className="text-[#65676B] text-[11.5px]">Business chat</span>
                         </div>
                      </div>
                      <div className="flex gap-4 text-[#1877F2] text-[18px] shrink-0 items-center">
                         {isPhoneEnabled && <span className="cursor-pointer">📞</span>}
                         <span className="cursor-pointer">📹</span>
                      </div>
                    </div>

                    {/* Chat Body */}
                    <div className="flex-1 bg-white p-3 flex flex-col gap-3 h-[450px] overflow-y-auto">
                      <p className="text-center text-[10px] text-[#65676B] mb-2 leading-relaxed px-4">
                        You opened this conversation through an ad. When you reply, {selectedPageData?.name || "the business"} will be able to see your public info and which ad you clicked.
                      </p>
                      
                      {/* Greeting Message Bubble */}
                      <div className="flex items-end gap-2 mt-1">
                         {selectedPageData?.picture?.data?.url ? <img loading="lazy" decoding="async" src={selectedPageData.picture.data.url} className="w-6 h-6 rounded-full object-cover shrink-0" /> : <div className="w-6 h-6 bg-slate-200 rounded-full shrink-0"></div>}
                         <div className="flex flex-col gap-1.5 max-w-[80%]">
                           <div className="bg-[#E4E6EB] text-[#050505] text-[13.5px] px-3.5 py-2.5 rounded-2xl rounded-bl-sm leading-[1.4] break-words whitespace-pre-wrap">
                              {msgGreeting ? (
                                msgGreeting.includes('{{customer_name}}') ? 
                                  <span>Hi <span className="bg-[#D8DADF] px-1.5 py-0.5 rounded text-[#050505] mx-0.5">Seng</span>{msgGreeting.split('{{customer_name}}')[1]}</span> 
                                  : msgGreeting
                              ) : "..."}
                           </div>
                           
                           {/* Greeting Uploaded Media */}
                           {greetingType !== 'text' && greetingMediaUrl && (
                             <div className="rounded-xl overflow-hidden border border-[#CED0D4]">
                               {greetingType === 'image' ? (
                                 <img loading="lazy" decoding="async" src={greetingMediaUrl} alt="Media" className="w-full h-auto object-cover max-h-[160px]" />
                               ) : (
                                 <video src={greetingMediaUrl} className="w-full h-auto object-cover max-h-[160px]" controls />
                               )}
                             </div>
                           )}
                         </div>
                      </div>

                      {/* 🌟 Live Preview: Ad Image Carousel Card */}
                      {includeAdImages && (
                        <div className="mt-1 w-[85%] self-end bg-white border border-[#CED0D4] rounded-xl overflow-hidden shadow-sm relative group cursor-pointer">
                          <div className="h-[140px] flex w-full relative">
                            <div className="w-1/2 bg-black flex items-center justify-center overflow-hidden">
                                <img loading="lazy" decoding="async" src="https://images.unsplash.com/photo-1543163521-1bf539c55dd2?w=300&q=80" className="object-cover h-full w-full opacity-90" alt="Ad 1" />
                            </div>
                            <div className="w-1/2 bg-black flex items-center justify-center overflow-hidden border-l border-white/20">
                                <img loading="lazy" decoding="async" src="https://images.unsplash.com/photo-1595950653106-6c9ebd614d3a?w=300&q=80" className="object-cover h-full w-full opacity-90" alt="Ad 2" />
                            </div>
                            <div className="absolute right-1 top-1/2 -translate-y-1/2 w-6 h-6 bg-white rounded-full shadow flex items-center justify-center">
                               <span className="text-[#050505] text-[10px] ml-0.5">▶</span>
                            </div>
                          </div>
                          <div className="p-3 text-center border-t border-[#CED0D4] hover:bg-slate-50 transition">
                            <span className="text-[14px] text-[#050505] font-semibold block truncate">{adButtonText}</span>
                          </div>
                        </div>
                      )}

                      {/* Dynamic Chat History */}
                      {chatHistory.map((chat, idx) => (
                        <div key={idx} className={`flex flex-col gap-2 mt-2 ${chat.sender === 'user' ? 'items-end' : 'items-start'}`}>
                          {chat.sender === 'user' ? (
                            <div className="bg-[#0084FF] text-white text-[13.5px] px-3.5 py-2.5 rounded-2xl rounded-br-sm max-w-[85%] break-words">{chat.text}</div>
                          ) : (
                            <div className="flex items-end gap-2.5">
                              {selectedPageData?.picture?.data?.url ? <img loading="lazy" decoding="async" src={selectedPageData.picture.data.url} className="w-6 h-6 rounded-full object-cover shrink-0" /> : <div className="w-6 h-6 bg-slate-200 rounded-full shrink-0"></div>}
                              <div className="bg-[#E4E6EB] text-[#050505] text-[13.5px] px-3.5 py-2.5 rounded-2xl rounded-bl-sm max-w-[85%] break-words">{chat.text}</div>
                            </div>
                          )}
                        </div>
                      ))}

                      {/* Question Chips */}
                      <div className="flex flex-col gap-2 mt-3 items-end w-full pb-2">
                         {msgQuestions.filter(q => q.q.trim() !== "").map((q, idx) => (
                           <div key={idx} onClick={() => {
                               const newHistory = [...chatHistory, { sender: 'user', text: q.q }];
                               setChatHistory(newHistory);
                               setTimeout(() => { setChatHistory([...newHistory, { sender: 'bot', text: q.a || "Thanks for reaching out! We'll get back to you shortly." }]); }, 500);
                             }} className="border-[1.5px] border-[#1877F2] text-[#1877F2] font-semibold text-[13px] px-4 py-1.5 rounded-full max-w-[85%] text-center cursor-pointer hover:bg-[#F0F8FF] break-words shadow-sm">
                              {q.q}
                           </div>
                         ))}
                      </div>
                   </div>

                   {/* Footer Input */}
                   <div className="p-2.5 bg-white border-t border-slate-100 flex items-center gap-3 text-[#1877F2]">
                      <svg className="w-5 h-5 cursor-pointer" fill="currentColor" viewBox="0 0 24 24"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm5 11h-4v4h-2v-4H7v-2h4V7h2v4h4v2z"/></svg>
                      <svg className="w-5 h-5 cursor-pointer" fill="currentColor" viewBox="0 0 24 24"><path d="M4 4h3l2-2h6l2 2h3c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2zM12 15c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4z"/></svg>
                      <svg className="w-5 h-5 cursor-pointer" fill="currentColor" viewBox="0 0 24 24"><path d="M21 19V5c0-1.1-.9-2-2-2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2zM8.5 13.5l2.5 3.01L14.5 12l4.5 6H5l3.5-4.5z"/></svg>
                      <svg className="w-5 h-5 cursor-pointer" fill="currentColor" viewBox="0 0 24 24"><path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3zm5.91-3c-.49 0-.9.36-.98.85C16.52 14.2 14.47 16 12 16s-4.52-1.8-4.93-4.15c-.08-.49-.49-.85-.98-.85-.61 0-1.09.54-1 1.14.49 3 2.89 5.35 5.91 5.78V20c0 .55.45 1 1 1s1-.45 1-1v-2.08c3.02-.43 5.42-2.78 5.91-5.78.1-.6-.39-1.14-1-1.14z"/></svg>
                      <div className="flex-1 bg-[#F0F2F5] h-[34px] rounded-full px-3 flex items-center text-[13px] text-[#65676B]">Aa</div>
                      <svg className="w-5 h-5 cursor-pointer text-[#1877F2]" fill="currentColor" viewBox="0 0 24 24"><path d="M1 21h4V9H1v12zm22-11c0-1.1-.9-2-2-2h-6.31l.95-4.57.03-.32c0-.41-.17-.79-.44-1.06L14.17 1 7.59 7.59C7.22 7.95 7 8.45 7 9v10c0 1.1.9 2 2 2h9c.83 0 1.54-.5 1.84-1.22l3.02-7.05c.09-.23.14-.47.14-.73v-2z"/></svg>
                   </div>
                 </div>
                 <div className="mt-4 text-[#65676B] text-[12px]">This message may look different across devices.</div>
              </div>

            </div>

            {/* Modal Footer (មានផ្ទុកប៊ូតុង Save ដែលតភ្ជាប់ជាមួយ API ត្រឹមត្រូវ) */}
            <div className="p-4 border-t border-[#CED0D4] flex justify-end items-center bg-white z-10">
              <div className="flex gap-3">
                <button 
                  type="button" 
                  onClick={() => setIsEditingConversations(false)} 
                  className="px-5 py-2 border border-[#CED0D4] rounded-md font-semibold text-[14px] text-[#050505] hover:bg-[#F0F2F5] transition"
                >
                  Cancel
                </button>
                
                <button 
                  type="button" 
                  onClick={handleSaveToFacebook} 
                  disabled={isSavingToFb}
                  className="px-8 py-2 rounded-md font-semibold text-[14px] text-white bg-[#1877F2] hover:bg-[#166FE5] transition shadow-sm disabled:opacity-50 flex items-center gap-2 justify-center min-w-[100px]"
                >
                  {isSavingToFb ? (
                    <><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div> Saving...</>
                  ) : (
                    "Save"
                  )}
                </button>
              </div>
            </div>
            
          </div>
        </div>
      )}

      {/* ============================================== */}
      {/* 🌟 Create Post Modal (រចនាថ្មី ដូច Facebook 100%) */}
      {/* ============================================== */}
      {isCreatePostOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col scale-100 transition-transform">
            
            {/* Header */}
            <div className="flex justify-between items-center px-4 py-3 border-b border-gray-200 relative">
              <div className="w-8"></div>
              <h3 className="font-bold text-[17px] text-slate-800">បង្កើត Post ថ្មី</h3>
              <button 
                onClick={() => { setIsCreatePostOpen(false); setSelectedFile(null); setPreviewUrl(""); setNewPostImage(""); }}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600 font-bold transition"
              >
                ✕
              </button>
            </div>

            <div className="p-4 flex flex-col gap-3">
              {/* Profile Context */}
              <div className="flex items-center gap-3">
                {selectedPageData?.picture?.data?.url ? (
                  <img loading="lazy" decoding="async" src={selectedPageData.picture.data.url} className="w-10 h-10 rounded-full object-cover border border-slate-200" alt="Page Profile" />
                ) : (
                  <div className="w-10 h-10 bg-slate-200 rounded-full"></div>
                )}
                <div className="flex flex-col">
                   <div className="font-bold text-[14px] text-slate-800 leading-tight">{selectedPageData?.name || "Page Name"}</div>
                   <div className="bg-slate-100 text-slate-600 text-[11px] font-bold px-2 py-0.5 rounded flex items-center gap-1 mt-0.5 w-fit">
                     🌎 Public <span className="text-[8px]">▼</span>
                   </div>
                </div>
              </div>

              {/* Text Area */}
              <textarea 
                rows={3}
                value={newPostMessage}
                onChange={(e) => setNewPostMessage(e.target.value)}
                placeholder="តើអ្នកកំពុងគិតអ្វី? (What's on your mind?)"
                className="w-full text-[16px] text-slate-800 outline-none resize-none placeholder-slate-400 mt-2"
              />

              {/* 🌟 ផ្ទាំងបង្ហាញរូបភាព ឬវីដេអូដែលបានជ្រើសរើស */}
              {previewUrl && (
                <div className="relative mt-2 border border-slate-200 rounded-lg p-1 bg-slate-50">
                  {selectedFile?.type.startsWith("video/") ? (
                    <video src={previewUrl} controls className="w-full max-h-[250px] object-contain rounded-md" />
                  ) : (
                    <img loading="lazy" decoding="async" src={previewUrl} alt="Preview" className="w-full max-h-[250px] object-contain rounded-md" />
                  )}
                  <button 
                    onClick={() => { setPreviewUrl(""); setSelectedFile(null); }} 
                    className="absolute top-2 right-2 bg-white/90 hover:bg-white text-slate-700 rounded-full w-8 h-8 flex items-center justify-center font-bold shadow-md transition"
                  >
                    ✕
                  </button>
                </div>
              )}

              {/* បង្ហាញរូបពី Link ប្រសិនបើមាន */}
              {!previewUrl && newPostImage && (
                <div className="relative mt-2 border border-slate-200 rounded-lg p-1 bg-slate-50">
                  <img loading="lazy" decoding="async" src={newPostImage} alt="Preview Link" className="w-full max-h-[250px] object-contain rounded-md" />
                  <button 
                    onClick={() => setNewPostImage("")} 
                    className="absolute top-2 right-2 bg-white/90 hover:bg-white text-slate-700 rounded-full w-8 h-8 flex items-center justify-center font-bold shadow-md transition"
                  >
                    ✕
                  </button>
                </div>
              )}

              {/* 🌟 Input លាក់សម្រាប់ Upload File */}
              <input 
                type="file" 
                id="media-upload" 
                className="hidden" 
                accept="image/*,video/*"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    setSelectedFile(file);
                    setPreviewUrl(URL.createObjectURL(file));
                    setNewPostImage(""); 
                  }
                }}
              />

              {/* Add to your post Bar */}
              <div className="border border-slate-300 rounded-lg p-2.5 flex items-center justify-between shadow-sm mt-2">
                <span className="text-[14px] font-bold text-slate-700 ml-2">Add to your post</span>
                <div className="flex gap-1">
                   <button 
                     onClick={() => document.getElementById('media-upload')?.click()} 
                     className="w-9 h-9 flex items-center justify-center hover:bg-slate-100 rounded-full transition text-[#45BD62] text-[22px]" 
                     title="Add Media from computer"
                   >
                     🖼️
                   </button>
                   <button 
                     onClick={() => { const url = prompt("សូមបញ្ចូលតំណភ្ជាប់មេឌៀ (URL):"); if(url) setNewPostImage(url); }} 
                     className="w-9 h-9 flex items-center justify-center hover:bg-slate-100 rounded-full transition text-[#1877F2] text-[22px]" 
                     title="Add Media from Link"
                   >
                     🔗
                   </button>
                   <button className="w-9 h-9 flex items-center justify-center hover:bg-slate-100 rounded-full transition text-[#F7B928] text-[22px] cursor-pointer">😊</button>
                   <button className="w-9 h-9 flex items-center justify-center hover:bg-slate-100 rounded-full transition text-[#F5533D] text-[22px] cursor-pointer">📍</button>
                </div>
              </div>

            </div>

            {/* Footer Publish Button (ប្តូរទៅជា Save Draft) */}
            <div className="px-4 pb-4">
              <button 
                type="button"
                disabled={(!newPostMessage && !selectedFile && !newPostImage)}
                onClick={() => {
                   // 🌟 បង្កើត Draft ID
                   const draftId = `draft_${Date.now()}`;
                   const newDraft = {
                     id: draftId,
                     message: newPostMessage,
                     full_picture: previewUrl || newPostImage,
                     file: selectedFile, // រក្សា File ទុកសម្រាប់ Upload ពេលចុច Publish ធំ
                     isDraft: true, // Mark ជា Draft
                     created_time: new Date().toISOString(),
                     likesCount: 0,
                     commentsCount: 0,
                     sharesCount: 0
                   };
                   
                   // បញ្ចូលទៅក្នុង State Posts (List ក្នុង Modal ជ្រើសរើស Post)
                   setPosts([newDraft, ...posts]);
                   setSelectedPost(draftId);
                   localStorage.setItem("selectedPost", draftId);
                   
                   setIsCreatePostOpen(false);
                   setNewPostMessage("");
                   setNewPostImage("");
                   setSelectedFile(null);
                   setPreviewUrl("");
                   alert("✅ បានរក្សាទុក (Save) Post ជា Draft ក្នុងតារាងរួចរាល់! សូមបន្តរៀបចំការ Boost រួចចុច Publish នៅខាងក្រោមបង្អស់។");
                }}
                className="btn-futuristic btn-shimmer w-full py-3 rounded-xl text-[15px] font-bold cursor-pointer shadow-md disabled:opacity-50 disabled:bg-[#E4E6EB] disabled:text-[#BCC0C4]"
              >
                <span className="relative z-10 flex items-center justify-center gap-2">
                  <span>💾</span> <span>Save Post</span>
                </span>
              </button>
            </div>

          </div>
        </div>
      )}

      

    {/* 🌟 ផ្ទាំង Loading & Success Modal */}
      {(loading || isSuccessModal) && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm transition-opacity duration-300">
          <div className="bg-white p-8 rounded-2xl shadow-2xl flex flex-col items-center max-w-sm w-full mx-4 transform transition-transform scale-100 animate-in fade-in zoom-in-95 duration-200">
            
            {loading ? (
              <>
                <div className="relative w-16 h-16 mb-6">
                  <div className="absolute inset-0 rounded-full border-4 border-slate-100"></div>
                  <div className="absolute inset-0 rounded-full border-4 border-[#1877F2] border-t-transparent animate-spin"></div>
                  <div className="absolute inset-0 flex items-center justify-center">
                    <span className="text-[#1877F2] text-xl">🚀</span>
                  </div>
                </div>
                <h3 className="text-[18px] font-bold text-slate-800 mb-2">កំពុងបញ្ជូនទិន្នន័យ...</h3>
                <p className="text-[13px] text-slate-500 text-center leading-relaxed">
                  ប្រព័ន្ធកំពុងរៀបចំ Campaign និងភ្ជាប់ទៅកាន់<br />
                  <strong className="text-slate-700">Facebook Ads Manager</strong><br />
                  សូមមេត្តារង់ចាំបន្តិច...
                </p>
              </>
            ) : (
              <>
                <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center text-3xl font-bold mb-4 shadow-inner">
                  ✓
                </div>
                <h3 className="text-[18px] font-bold text-slate-800 mb-2">ជោគជ័យយ៉ាងរលូន!</h3>
                <p className="text-[13px] text-slate-500 text-center leading-relaxed mb-6">
                  យុទ្ធនាការផ្សាយពាណិជ្ជកម្មរបស់អ្នកត្រូវបានបង្កើត និងបញ្ជូនចូលទៅកាន់ <strong className="text-slate-700">Ads Manager</strong> ដោយជោគជ័យ។
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setIsSuccessModal(false);
                    setActiveTab("MANAGE");
                    if (typeof window !== "undefined") {
                      localStorage.setItem("activeTab", "MANAGE");
                    }
                    
                    // ទាញយកទិន្នន័យថ្មីមកបង្ហាញភ្លាមៗ
                    if (typeof fetchCampaigns === 'function') {
                      fetchCampaigns();
                    }

                    // 🌟 បង្កើតបែបផែនលោតភ្លឹបភ្លែតៗ (Highlight & Pulse) លើជួរដំបូងបង្អស់នៃតារាង
                    setTimeout(() => {
                      const firstRow = document.querySelector('tbody tr');
                      if (firstRow) {
                        firstRow.classList.add('bg-blue-500/30', 'transition-all', 'duration-500');
                        setTimeout(() => {
                          firstRow.classList.remove('bg-blue-500/30');
                        }, 5000); // ភ្លឹបភ្លែតរយៈពេល ២ វិនាទី
                      }
                    }, 300);
                  }}
                  className="btn-futuristic btn-shimmer w-full py-3.5 rounded-xl font-black text-[15px] cursor-pointer shadow-lg shadow-indigo-500/30"
                >
                  <span className="relative z-10 flex items-center justify-center gap-2">
                    <span>🚀</span> <span>យល់ព្រម (OK)</span>
                  </span>
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* ============================================== */}
      {/* 🌟 ផ្ទាំង Pop-up សម្រាប់ Quick Edit (ស្តង់ដារ Facebook & Responsive) */}
      {/* ============================================== */}
      {isEditModalOpen && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-4">
          <div className={`rounded-2xl shadow-2xl w-full max-w-md max-h-[90vh] overflow-y-auto flex flex-col transform transition-all ${theme === 'dark' ? 'bg-[#0D1117] border border-slate-700' : 'bg-white border border-slate-100'}`}>
            
            <div className={`px-5 py-3.5 border-b flex justify-between items-center sticky top-0 z-10 ${theme === 'dark' ? 'border-slate-700 bg-[#1C2128]' : 'border-slate-200 bg-slate-50'}`}>
              <h2 className={`font-bold text-base sm:text-lg flex items-center gap-2 ${theme === 'dark' ? 'text-white' : 'text-[#050505]'}`}>
                <span className="bg-blue-100 text-blue-600 p-1.5 rounded-lg text-sm">✏️</span> កែប្រែយុទ្ធនាការរហ័ស
              </h2>
              <button type="button" onClick={() => setIsEditModalOpen(false)} className="text-[22px] leading-none text-slate-400 hover:text-red-500 cursor-pointer p-1">&times;</button>
            </div>

            <div className="p-4 sm:p-6 flex flex-col gap-4 sm:gap-5">
              <div>
                <label className={`block text-[13px] sm:text-[14px] font-bold mb-1.5 ${theme === 'dark' ? 'text-slate-200' : 'text-slate-700'}`}>១. ចំណងជើងយុទ្ធនាការ (Campaign Name)</label>
                <input type="text" value={editCampaignName} onChange={(e) => setEditCampaignName(e.target.value)} className={`w-full border rounded-xl p-3 outline-none focus:border-blue-500 font-semibold text-sm ${theme === 'dark' ? 'bg-[#0B0F17] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900'}`} />
              </div>

              <div>
                <label className={`block text-[13px] sm:text-[14px] font-bold mb-1.5 ${theme === 'dark' ? 'text-slate-200' : 'text-slate-700'}`}>២. ថវិកា (Budget)</label>
                <div className="relative">
                  <span className="absolute left-3.5 top-3 font-bold text-slate-500">$</span>
                  <input type="number" min="1" step="0.5" value={editBudget} onChange={(e) => setEditBudget(e.target.value)} className={`w-full border rounded-xl p-3 pl-8 outline-none focus:border-blue-500 font-bold text-sm sm:text-[15px] ${theme === 'dark' ? 'bg-[#0B0F17] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900'}`} />
                </div>
              </div>

              <div className={`p-3.5 sm:p-4 rounded-xl border ${theme === 'dark' ? 'bg-[#0B0F17] border-slate-700' : 'bg-slate-50 border-slate-200'}`}>
                 <label className={`block text-[13px] sm:text-[14px] font-bold mb-2.5 ${theme === 'dark' ? 'text-slate-200' : 'text-slate-700'}`}>៣. កាលវិភាគ (Schedule)</label>
                 <div className="flex flex-col gap-3">
                    <div className="flex-1">
                       <span className="block text-[11px] mb-1 text-slate-500 font-bold uppercase">ថ្ងៃចាប់ផ្តើម (Start)</span>
                       <input type="datetime-local" value={editStartDate} onChange={(e) => setEditStartDate(e.target.value)} className={`w-full border rounded-lg p-2.5 outline-none focus:border-blue-500 text-xs sm:text-[13.5px] cursor-pointer ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-800'}`} />
                    </div>
                    <div className="flex-1">
                       <span className="block text-[11px] mb-1 text-[#1877F2] font-bold uppercase">ថ្ងៃបញ្ចប់ (End)</span>
                       <input type="datetime-local" value={editEndDate} onChange={(e) => setEditEndDate(e.target.value)} className={`w-full border rounded-lg p-2.5 outline-none focus:border-[#1877F2] focus:ring-1 focus:ring-[#1877F2] text-xs sm:text-[13.5px] font-bold cursor-pointer shadow-sm ${theme === 'dark' ? 'bg-[#1C2128] border-[#1877F2]/50 text-white' : 'bg-white border-[#1877F2]/30 text-slate-900'}`} />
                    </div>
                 </div>
              </div>
            </div>

            <div className={`p-4 border-t flex flex-row justify-end gap-2.5 sticky bottom-0 z-10 ${theme === 'dark' ? 'border-slate-700 bg-[#1C2128]' : 'border-slate-200 bg-slate-50'}`}>
              <button type="button" onClick={() => setIsEditModalOpen(false)} className={`px-4 sm:px-5 py-2.5 rounded-xl font-bold text-xs sm:text-[14px] border transition cursor-pointer ${theme === 'dark' ? 'bg-[#0D1117] border-slate-600 text-slate-300 hover:bg-[#0B0F17]' : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'}`}>បោះបង់</button>
              <button type="button" onClick={handleSaveQuickEdit} disabled={isSavingEdit || !editCampaignName} className="px-6 sm:px-8 py-2.5 rounded-xl font-bold text-xs sm:text-[14px] text-white bg-[#1877F2] hover:bg-[#166FE5] shadow-sm disabled:opacity-50 cursor-pointer">
                {isSavingEdit ? 'កំពុងរក្សាទុក...' : '✓ រក្សាទុក'}
              </button>
            </div>

          </div>
        </div>
      )}

      {/* ============================================== */}
      {/* 🌟 Custom Reset Placements Modal (ទំនើប និងស្អាត) */}
      {/* ============================================== */}
      {isResetModalOpen && (
        <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className={`rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden flex flex-col p-6 transform transition-all scale-100 ${theme === 'dark' ? 'bg-[#0D1117] text-white border border-slate-700' : 'bg-white text-slate-900'}`}>
            
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-full bg-red-100 text-red-600 flex items-center justify-center text-xl shrink-0 font-bold">
                🔄
              </div>
              <div>
                <h3 className="font-bold text-base">កំណត់ឡើងវិញ (Restart)</h3>
                <p className="text-xs text-slate-400">តើបងចង់សម្រេចចិត្តកំណត់ Placements ឡើងវិញមែនទេ?</p>
              </div>
            </div>

            <p className={`text-xs leading-relaxed mb-6 p-3 rounded-xl border ${theme === 'dark' ? 'bg-[#0B0F17] border-slate-700 text-slate-300' : 'bg-slate-50 border-slate-200 text-slate-600'}`}>
              សកម្មភាពនេះនឹងលុបការកំណត់ Manual Placements ទាំងអស់ ហើយទម្លាក់វាឱ្យត្រឡប់ទៅទម្រង់ដើម (Default) វិញភ្លាមៗ។
            </p>

            <div className="flex gap-3 justify-end">
              <button 
                type="button" 
                onClick={() => setIsResetModalOpen(false)} 
                className={`px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer border ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-slate-200 hover:bg-[#4E4F50]' : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'}`}
              >
                បោះបង់
              </button>
              
              <button 
                type="button" 
                onClick={() => {
                  // 1. លុបទិន្នន័យចេញពី localStorage
                  localStorage.removeItem("placementType");
                  localStorage.removeItem("platforms");
                  localStorage.removeItem("detailedPlacements");
                  localStorage.removeItem("deviceType");

                  // 2. កំណត់តម្លៃដើម (Default States) មកវិញ
                  setPlacementType("ADVANTAGE");
                  setDeviceType("MOBILE"); 
                  setPlatforms({
                    facebook: true, 
                    instagram: false, 
                    audienceNetwork: false, 
                    messenger: true, 
                    whatsapp: false, 
                    threads: false
                  });
                  setDetailedPlacements({
                    fb_feed: true, fb_profile: true, ig_feed: true, ig_profile: true, fb_marketplace: true, fb_right_col: true, ig_explore: true, fb_business: true, threads_feed: true, fb_notifications: true,
                    ig_stories: true, fb_stories: true, msg_stories: true, ig_reels: true, fb_reels: true, wa_status: false,
                    instream_reels: true, fb_reels_ads: true,
                    fb_search: true, ig_search: true,
                    wa_messages: false,
                    an_native: true, an_rewarded: true
                  });

                  // 3. បិទ Modal ភ្លាម (គ្មាន alert មកខ្វល់ខ្វាយទៀតទេ)
                  setIsResetModalOpen(false);
                }} 
                className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-red-600 hover:bg-red-700 transition shadow-sm cursor-pointer"
              >
                យល់ព្រម (OK)
              </button>
            </div>

          </div>
        </div>
      )}

      {/* ============================================== */}
      {/* 🌟 1. ផ្ទាំង Duplicate Ad Modal (Z-Index: 50) */}
      {/* ============================================== */}
      {isDuplicateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          {/* 🌟 កែប្រែត្រង់នេះ៖ បន្ថែម max-h-[90vh] និង overflow-y-auto ដើម្បីឱ្យវាមាន Scrollbar អូសចុះអូសឡើង និងមិនបាត់ប៊ូតុង */}
          <div className={`rounded-2xl shadow-2xl w-full max-w-xl max-h-[90vh] overflow-y-auto flex flex-col transform transition-all custom-scrollbar ${theme === 'dark' ? 'bg-[#0D1117] border border-slate-700 text-white' : 'bg-white border border-slate-100 text-slate-900'}`}>
            
            {/* Header */}
            <div className={`px-6 py-4 border-b flex justify-between items-center sticky top-0 z-20 ${theme === 'dark' ? 'border-slate-700 bg-[#1C2128]' : 'border-slate-200 bg-slate-50'}`}>
              <h2 className="font-bold text-lg flex items-center gap-2.5">
                <span className="bg-blue-100 text-blue-600 p-1.5 rounded-lg text-sm">📄</span> Duplicate & Edit Ad
              </h2>
              <button type="button" onClick={() => setIsDuplicateModalOpen(false)} className="text-[24px] leading-none text-slate-400 hover:text-red-500 cursor-pointer">&times;</button>
            </div>

            {/* Body Content */}
            <div className="p-6 flex flex-col gap-6">
              <div>
                <label className="block text-[14px] font-bold mb-2">{lang === 'kh' ? 'ឈ្មោះការផ្សាយ' : 'Ad Name'}</label>
                <input type="text" value={duplicateAdName} onChange={(e) => setDuplicateAdName(e.target.value)} className={`w-full border rounded-xl p-3 outline-none focus:border-blue-500 font-semibold ${theme === 'dark' ? 'bg-[#0B0F17] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900'}`} />
              </div>

              {/* Ad Creative Preview (ដែលយើងទើបតែធ្វើឱ្យធំស្អាត) */}
              <div className={`p-4 rounded-xl border ${theme === 'dark' ? 'bg-[#0B0F17] border-slate-700' : 'bg-slate-50 border-slate-200'}`}>
                <label className="block text-[14px] font-bold mb-3">Ad creative (ជ្រើសរើស Post ថ្មី)</label>
                
                {/* 🌟 ប្រអប់ Preview Post ធំពេញទម្រង់ */}
                <div className={`w-full border rounded-2xl overflow-hidden mb-4 shadow-sm ${theme === 'dark' ? 'bg-[#0D1117] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900'}`}>
                  
                  {/* Header Page */}
                  <div className="p-3.5 flex justify-between items-start">
                    <div className="flex items-center gap-2.5">
                      {selectedPageData?.picture?.data?.url ? (
                        <img loading="lazy" decoding="async" src={selectedPageData.picture.data.url} className="w-9 h-9 rounded-full object-cover border" alt="Page Logo" />
                      ) : (
                        <div className="w-9 h-9 bg-blue-600 text-white rounded-full flex items-center justify-center font-bold text-xs">f</div>
                      )}
                      <div>
                        <div className="font-bold text-[13px] leading-tight">{selectedPageData?.name || fbPageName || "Page Name"}</div>
                        <div className="text-[11px] text-slate-400 flex items-center gap-1">Sponsored ● 🌎</div>
                      </div>
                    </div>
                    <span className="text-slate-400 font-bold">...</span>
                  </div>

                  {/* Message */}
                  <div className="px-3.5 pb-2 text-[13px] line-clamp-3 leading-snug">
                    {posts.find(p => p.id === duplicatePostId)?.message || posts.find(p => p.id === duplicatePostId)?.story || "[គ្មានអត្ថបទបង្ហាញ ឬមិនទាន់ជ្រើសរើស Post]"}
                  </div>

                  {/* Media */}
                  {(() => {
                    const matchedPost = posts.find(p => p.id === duplicatePostId);
                    if (!matchedPost) return <div className="w-full h-[180px] bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-xs text-slate-400">គ្មានរូបភាព</div>;

                    const subAtts = matchedPost.attachments?.data?.[0]?.subattachments?.data;
                    if (subAtts && subAtts.length > 0) {
                      return (
                        <div className="grid grid-cols-2 gap-0.5 w-full max-h-[260px] overflow-hidden bg-slate-200 dark:bg-slate-800 relative">
                          {subAtts.slice(0, 3).map((sub: any, idx: number) => (
                            <img loading="lazy" decoding="async" key={idx} src={sub.media?.image?.src || matchedPost.full_picture} className="w-full h-[125px] object-cover" alt="Sub" />
                          ))}
                          {subAtts.length > 3 ? (
                            <div className="relative w-full h-[125px]">
                              <img loading="lazy" decoding="async" src={subAtts[3].media?.image?.src || matchedPost.full_picture} className="w-full h-full object-cover brightness-75" alt="Extra" />
                              <div className="absolute inset-0 flex items-center justify-center bg-black/40 text-white font-bold text-xl">
                                +{subAtts.length - 3}
                              </div>
                            </div>
                          ) : (
                            subAtts[2] && <img loading="lazy" decoding="async" src={subAtts[2].media?.image?.src} className="w-full h-[125px] object-cover" alt="Img 3" />
                          )}
                        </div>
                      );
                    } else if (matchedPost.full_picture) {
                      return <img loading="lazy" decoding="async" src={matchedPost.full_picture} className="w-full object-cover max-h-[260px]" alt="Full picture" />;
                    } else {
                      return <div className="w-full h-[160px] bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-xs text-slate-400">No Image</div>;
                    }
                  })()}

                  {/* Messenger Bar */}
                  <div className="px-3.5 py-2.5 flex justify-between items-center bg-[#F0F2F5] dark:bg-[#1C2128]">
                    <div className="flex flex-col">
                      <span className="text-[10px] uppercase font-bold text-slate-500">CHAT IN MESSENGER</span>
                      <span className="font-bold text-[13px]">Send message</span>
                    </div>
                    <button type="button" className="px-3.5 py-1.5 rounded-lg text-xs font-bold bg-[#E4E6EB] text-[#050505] dark:bg-[#4E4F50] dark:text-white">Send</button>
                  </div>

                  {/* Footer Stats */}
                  <div className="px-3.5 py-2 flex justify-between text-[12px] border-t border-slate-200 dark:border-slate-700 text-slate-500">
                    <div className="flex gap-4 font-semibold">
                      <span>👍 {posts.find(p => p.id === duplicatePostId)?.likesCount || 0}</span>
                      <span>💬 {posts.find(p => p.id === duplicatePostId)?.commentsCount || 0}</span>
                      <span>⤴️ {posts.find(p => p.id === duplicatePostId)?.sharesCount || 0}</span>
                    </div>
                  </div>

                </div>

                <button 
                  type="button" 
                  onClick={() => { setPostSelectionContext('duplicate'); setIsPostMenuOpen(true); }} 
                  className="w-full rounded-xl py-3 text-sm font-bold flex items-center justify-center gap-2 text-white bg-blue-600 hover:bg-blue-700 transition shadow-md cursor-pointer"
                >
                  <span className="text-lg leading-none mb-0.5">📄</span> Select new post
                </button>
              </div>
            </div>

            {/* Footer Buttons (ប៊ូតុងបោះបង់ និង Duplicate ដាក់ជាប់ស្អិតខាងក្រោម មាន z-20 មិនឱ្យបាត់) */}
            <div className={`px-6 py-4 border-t flex justify-end gap-3 sticky bottom-0 z-20 shadow-md ${theme === 'dark' ? 'border-slate-700 bg-[#1C2128]' : 'border-slate-200 bg-slate-50'}`}>
              <button type="button" onClick={() => setIsDuplicateModalOpen(false)} className={`px-5 py-2.5 rounded-xl font-bold text-[14px] border transition cursor-pointer ${theme === 'dark' ? 'bg-[#0D1117] border-slate-600 text-slate-300 hover:bg-[#0B0F17]' : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'}`}>បោះបង់</button>
              <button type="button" onClick={executeDuplicate} className="px-8 py-2.5 rounded-xl font-bold text-[14px] text-white bg-blue-600 hover:bg-blue-700 shadow-sm disabled:opacity-50 flex items-center gap-2 cursor-pointer">
                {isDuplicating ? <><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div> Duplicating...</> : '📄 Duplicate Ad'}
              </button>
            </div>

          </div>
        </div>
      )}

      {/* 🌟 Modal សម្រាប់កែប្រែព័ត៌មានអតិថិជន (Edit Client Modal) */}
      {isEditClientModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-[99999] p-4">
          <div className={`rounded-2xl max-w-lg w-full p-6 shadow-2xl border ${theme === 'dark' ? 'bg-[#0D1117] border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-900'}`}>
            
            <div className="flex justify-between items-center mb-4 border-b pb-3 dark:border-slate-700">
              <h3 className="font-bold text-lg flex items-center gap-2">
                <span>✏️</span> កែប្រែព័ត៌មានអតិថិជន
              </h3>
              <button onClick={() => setIsEditClientModalOpen(false)} className="text-gray-400 hover:text-red-500 text-xl font-bold cursor-pointer">&times;</button>
            </div>

            <form onSubmit={handleUpdateClient} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold mb-1 text-slate-500 uppercase">ឈ្មោះអតិថិជន / ហាង</label>
                <input 
                  type="text" 
                  value={editClientName} 
                  onChange={(e) => setEditClientName(e.target.value)} 
                  required 
                  className={`w-full p-3 rounded-xl border text-sm outline-none font-medium ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900'}`} 
                />
              </div>

              <div>
                <label className="block font-bold mb-1 text-slate-500 uppercase">អ៊ីមែល (Email)</label>
                <input 
                  type="email" 
                  value={editClientEmail} 
                  onChange={(e) => setEditClientEmail(e.target.value)} 
                  required 
                  className={`w-full p-3 rounded-xl border text-sm outline-none font-medium ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900'}`} 
                />
              </div>

              <div>
                <label className="block font-bold mb-1 text-slate-500 uppercase">លេខទូរស័ព្ទ (Phone)</label>
                <input 
                  type="text" 
                  value={editClientPhone} 
                  onChange={(e) => setEditClientPhone(e.target.value)} 
                  className={`w-full p-3 rounded-xl border text-sm outline-none font-medium ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900'}`} 
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1 text-slate-500 uppercase">កញ្ចប់សេវា</label>
                  <input 
                    type="text" 
                    value={editPackageName} 
                    onChange={(e) => setEditPackageName(e.target.value)} 
                    className={`w-full p-3 rounded-xl border text-sm outline-none font-medium ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900'}`} 
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1 text-slate-500 uppercase">ទឹកប្រាក់ ($)</label>
                  <input 
                    type="number" 
                    value={editAmountPaid} 
                    onChange={(e) => setEditAmountPaid(e.target.value)} 
                    className={`w-full p-3 rounded-xl border text-sm outline-none font-bold text-emerald-500 ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900'}`} 
                  />
                </div>
              </div>

              {/* 🌟 ផ្នែកបន្ថែមថ្មី៖ ប្រអប់សារ៉េថ្ងៃខែចាប់ផ្តើម និងថ្ងៃខែផុតកំណត់ */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1 text-slate-500 uppercase">ថ្ងៃខែចាប់ផ្តើម (Start Date)</label>
                  <input 
                    type="date" 
                    value={editStartDate} 
                    onChange={(e) => setEditStartDate(e.target.value)} 
                    className={`w-full p-3 rounded-xl border text-sm outline-none font-medium cursor-pointer ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900'}`} 
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1 text-slate-500 uppercase">ថ្ងៃខែផុតកំណត់ (Expiry Date)</label>
                  <input 
                    type="date" 
                    value={editExpiryDate} 
                    onChange={(e) => setEditExpiryDate(e.target.value)} 
                    className={`w-full p-3 rounded-xl border text-sm outline-none font-bold text-red-500 cursor-pointer ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900'}`} 
                  />
                </div>
              </div>

              <div className="flex gap-3 pt-3">
                <button 
                  type="button" 
                  onClick={() => setIsEditClientModalOpen(false)} 
                  className="flex-1 py-3 rounded-xl font-bold text-xs border border-slate-300 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                >
                  បោះបង់
                </button>
                <button 
                  type="submit" 
                  className="flex-1 py-3 rounded-xl font-bold text-xs btn-futuristic btn-shimmer shadow-md cursor-pointer"
                >
                  <span className="relative z-10">✓ រក្សាទុកការកែប្រែ</span>
                </button>
              </div>
            </form>

          </div>
        </div>
      )}

      {/* 🌟 Mobile Bottom Navigation Bar (Floating Puffy & Rounded Style) */}
      <nav className={`md:hidden fixed bottom-3 left-4 right-4 z-[99999] flex justify-around items-center h-[64px] px-3 rounded-[32px] shadow-[0_10px_30px_rgba(0,0,0,0.15),0_1px_3px_rgba(0,0,0,0.1)] transition-all duration-300 ${
        theme === 'dark' 
          ? 'bg-[#0D1117]/95 border border-slate-700/60 text-slate-200 shadow-[0_10px_30px_rgba(0,0,0,0.4)]' 
          : 'bg-white/95 border border-slate-100 text-slate-700'
      }`}>
         
         {/* Tab 1: Create */}
         <button 
            type="button"
            onClick={() => handleTabChange("CREATE")}
            className={`flex flex-col items-center justify-center w-full h-full gap-0.5 transition-all duration-200 cursor-pointer group`}
         >
            <div className={`px-4 py-1.5 rounded-[20px] flex items-center justify-center transition-all duration-300 ${
               activeTab === "CREATE" 
                  ? 'btn-futuristic shadow-[0_4px_16px_rgba(79,70,229,0.5)] scale-105' 
                  : 'hover:bg-slate-500/10'
            }`}>
               <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                 <path d="M12 20h9"/>
                 <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>
               </svg>
            </div>
            <span className={`text-[10px] tracking-tight font-bold ${activeTab === "CREATE" ? (theme === 'dark' ? 'text-white' : 'text-indigo-600') : 'opacity-70'}`}>{t.createShort}</span>
         </button>

         {/* Tab 2: Manage */}
         <button 
            type="button"
            onClick={() => handleTabChange("MANAGE")}
            className={`flex flex-col items-center justify-center w-full h-full gap-0.5 transition-all duration-200 cursor-pointer group`}
         >
            <div className={`px-4 py-1.5 rounded-[20px] flex items-center justify-center transition-all duration-300 ${
               activeTab === "MANAGE" 
                  ? 'btn-futuristic shadow-[0_4px_16px_rgba(79,70,229,0.5)] scale-105' 
                  : 'hover:bg-slate-500/10'
            }`}>
               <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                 <line x1="18" y1="20" x2="18" y2="10"/>
                 <line x1="12" y1="20" x2="12" y2="4"/>
                 <line x1="6" y1="20" x2="6" y2="14"/>
               </svg>
            </div>
            <span className={`text-[10px] tracking-tight font-bold ${activeTab === "MANAGE" ? (theme === 'dark' ? 'text-white' : 'text-indigo-600') : 'opacity-70'}`}>{t.manageShort}</span>
         </button>

         {/* Tab 3: AI Copy */}
         <button 
            type="button"
            onClick={() => handleTabChange("AI")}
            className={`flex flex-col items-center justify-center w-full h-full gap-0.5 transition-all duration-200 cursor-pointer group`}
         >
            <div className={`px-4 py-1.5 rounded-[20px] flex items-center justify-center transition-all duration-300 ${
               activeTab === "AI" 
                  ? 'bg-gradient-to-r from-indigo-600 via-purple-600 to-pink-600 text-white shadow-[0_4px_12px_rgba(99,102,241,0.4)] scale-105' 
                  : 'hover:bg-slate-500/10'
            }`}>
               <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                 <path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3L12 3z"/>
               </svg>
            </div>
            <span className={`text-[10px] tracking-tight font-bold ${activeTab === "AI" ? 'text-indigo-600 dark:text-indigo-400' : 'opacity-70'}`}>AI Copy</span>
         </button>

         {/* 🌟 Tab 4 ថ្មី: Setting (មាន Menu លោតឡើងលើ) */}
         <div className="relative flex flex-col items-center justify-center w-full h-full">
            <button 
               type="button"
               onClick={() => setIsMobileSettingsOpen(!isMobileSettingsOpen)}
               className={`flex flex-col items-center justify-center w-full h-full gap-0.5 transition-all duration-200 cursor-pointer group`}
            >
               <div className={`px-4 py-1.5 rounded-[20px] flex items-center justify-center transition-all duration-300 ${
                  (activeTab === "PAYMENTS" || activeTab === "SETTINGS" || activeTab === "SUBSCRIPTIONS") 
                     ? 'btn-futuristic shadow-[0_4px_12px_rgba(79,70,229,0.4)] scale-105' 
                     : 'hover:bg-slate-500/10'
               }`}>
                  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="3"/>
                    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/>
                  </svg>
               </div>
               <span className={`text-[10px] tracking-tight font-bold ${(activeTab === "PAYMENTS" || activeTab === "SETTINGS" || activeTab === "SUBSCRIPTIONS") ? (theme === 'dark' ? 'text-white' : 'text-indigo-600') : 'opacity-70'}`}>Setting</span>
            </button>

            {/* កូន Menu ធ្លាក់ឡើងលើ (Drop-up) ទំនើបទាន់សម័យ */}
            {isMobileSettingsOpen && (
               <>
                  <div className="fixed inset-0 z-40" onClick={() => setIsMobileSettingsOpen(false)}></div>
                  <div className={`absolute bottom-[115%] right-0 w-[250px] border rounded-3xl shadow-2xl z-50 p-3 flex flex-col gap-2 animate-in slide-in-from-bottom-2 fade-in duration-200 ${theme === 'dark' ? 'bg-[#0B0F17] border-slate-700' : 'bg-white border-slate-100'}`}>
                     
                     {/* 🌟 ១. គ្រប់គ្រងអតិថិជន (បង្ហាញតែ Admin) */}
                     {isAdmin && (
                        <button
                           type="button"
                           onClick={() => { handleTabChange("SUBSCRIPTIONS"); setIsMobileSettingsOpen(false); }}
                           className={`flex items-center gap-3 px-4 py-3.5 rounded-xl text-[13.5px] font-bold transition-all text-left relative ${
                              activeTab === 'SUBSCRIPTIONS' 
                                 ? 'bg-gradient-to-r from-emerald-500 to-teal-600 text-white shadow-md' 
                                 : (theme === 'dark' ? 'bg-[#0D1117] text-slate-200 hover:bg-[#1C2128] border border-slate-700' : 'bg-slate-50 text-slate-700 hover:bg-slate-100 border border-slate-200')
                           }`}
                        >
                           <span className="text-lg leading-none">👥</span> 
                           <span className="flex-1">{lang === 'kh' ? 'គ្រប់គ្រងអតិថិជន' : 'Manage Clients'}</span>
                           {pendingSlipsCount > 0 && (
                              <span className="absolute -top-2 -right-2 bg-red-500 text-white px-2 py-0.5 rounded-full text-[10px] font-black shadow-sm border-2 border-white dark:border-[#0B0F17] animate-bounce">
                                 {pendingSlipsCount} ថ្មី
                              </span>
                           )}
                        </button>
                     )}

                     {/* 🌟 ២. ការទូទាត់ Payment */}
                     <button
                        type="button"
                        onClick={() => { handleTabChange("PAYMENTS"); setIsMobileSettingsOpen(false); }}
                        className={`flex items-center gap-3 px-4 py-3.5 rounded-xl text-[13.5px] font-bold transition-all text-left ${
                           activeTab === 'PAYMENTS' 
                              ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-md' 
                              : (theme === 'dark' ? 'bg-[#0D1117] text-slate-200 hover:bg-[#1C2128] border border-slate-700' : 'bg-slate-50 text-slate-700 hover:bg-slate-100 border border-slate-200')
                        }`}
                     >
                        <span className="text-lg leading-none">💳</span> <span className="flex-1">{t.payments}</span>
                     </button>
                     
                     {/* 🌟 ៣. Change Password */}
                     <button
                        type="button"
                        onClick={() => { handleTabChange("SETTINGS"); setIsMobileSettingsOpen(false); }}
                        className={`flex items-center gap-3 px-4 py-3.5 rounded-xl text-[13.5px] font-bold transition-all text-left ${
                           activeTab === 'SETTINGS' 
                              ? 'bg-gradient-to-r from-blue-500 to-indigo-600 text-white shadow-md' 
                              : (theme === 'dark' ? 'bg-[#0D1117] text-slate-200 hover:bg-[#1C2128] border border-slate-700' : 'bg-slate-50 text-slate-700 hover:bg-slate-100 border border-slate-200')
                        }`}
                     >
                        <span className="text-lg leading-none">🛡️</span> <span className="flex-1">{t.changePassword}</span>
                     </button>

                     {/* 🌟 ៥. ភ្ជាប់ Telegram Bot */}
                     <button
                        type="button"
                        onClick={() => { handleTabChange("TELEGRAM"); setIsMobileSettingsOpen(false); }}
                        className={`flex items-center gap-3 px-4 py-3.5 rounded-xl text-[13.5px] font-bold transition-all text-left ${
                           activeTab === 'TELEGRAM' 
                              ? 'bg-gradient-to-r from-sky-500 to-blue-600 text-white shadow-md' 
                              : (theme === 'dark' ? 'bg-[#0D1117] text-slate-200 hover:bg-[#1C2128] border border-slate-700' : 'bg-slate-50 text-slate-700 hover:bg-slate-100 border border-slate-200')
                        }`}
                     >
                        <span className="text-lg leading-none">🤖</span> <span className="flex-1">{t.telegramBot}</span>
                     </button>

                     <div className={`my-0.5 border-t ${theme === 'dark' ? 'border-slate-800' : 'border-slate-100'}`}></div>
                     
                     {/* 🌟 ៤. Log out */}
                     <button
                        type="button"
                        onClick={() => { handleLogout(); setIsMobileSettingsOpen(false); }}
                        className={`flex items-center gap-3 px-4 py-3.5 rounded-xl text-[13.5px] font-bold text-left transition-all border ${
                           theme === 'dark' 
                              ? 'bg-red-950/40 text-red-400 hover:bg-red-900/40 border-red-900/50' 
                              : 'bg-red-50 text-red-600 hover:bg-red-100 border-red-200'
                        }`}
                     >
                        <span className="text-lg leading-none">🚪</span> <span className="flex-1">{t.logout}</span>
                     </button>

                  </div>
               </>
            )}
         </div>

      </nav>
      {/* 🚀 AI Audit Modal */}
      {isAuditModalOpen && (
        <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className={`rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col p-6 ${theme === 'dark' ? 'bg-[#0D1117] text-white border border-slate-700' : 'bg-white text-slate-900'}`}>

            <div className="flex justify-between items-center border-b pb-3 mb-3">
              <div className="flex items-center gap-3">
                <h3 className="font-bold text-lg flex items-center gap-2">
                  <span>🤖</span> វិភាគការផ្សាយពាណិជ្ជកម្ម (AI Audit)
                </h3>
                {auditResult && !auditLoading && (
                  <button 
                    type="button"
                    onClick={() => speakKhmerText(`${auditResult.title}។ ${auditResult.analysis}។ ${auditResult.recommendation}`)}
                    className={`p-2 rounded-full border transition cursor-pointer flex items-center gap-1 text-xs font-bold ${
                      isSpeaking ? 'bg-red-500 text-white border-red-600 animate-pulse' : 'bg-purple-100 text-purple-700 border-purple-200 hover:bg-purple-200'
                    }`}
                  >
                    <span>🔊</span> <span>{isSpeaking ? "ឈប់អាន" : "ស្តាប់សំឡេង"}</span>
                  </button>
                )}
              </div>
              <button onClick={() => { if ('speechSynthesis' in window) window.speechSynthesis.cancel(); setIsAuditModalOpen(false); }} className="text-xl font-bold text-slate-400 hover:text-red-500 cursor-pointer">&times;</button>
            </div>

            {/* 🏷️ Source Badge: បង្ហាញច្បាស់ៗថាប្រើ Gemini Key ទីប៉ុន្មាន */}
            {auditResult && !auditLoading && auditResult.source && (
              <div className="mb-4 px-3 py-1.5 bg-blue-500/10 border border-blue-500/30 text-blue-600 dark:text-blue-400 rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-xs">
                <span>📌</span> <span>{auditResult.source}</span>
              </div>
            )}

            {auditLoading ? (
              <div className="py-16 flex flex-col items-center justify-center gap-4">
                <div className="w-10 h-10 border-4 border-purple-500/20 border-t-purple-600 rounded-full animate-spin"></div>
                <p className="text-sm font-bold text-purple-600 dark:text-purple-400">🤖 AI កំពុងវិភាគទិន្នន័យ Ad នេះជូនបង សូមរង់ចាំបន្តិច...</p>
              </div>
            ) : auditResult ? (
              <div className="flex flex-col gap-4">
                <div className={`p-4 rounded-xl flex items-center gap-3 border ${
                  auditResult.statusColor === 'green' ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-500' :
                  auditResult.statusColor === 'yellow' ? 'bg-amber-500/10 border-amber-500/30 text-amber-500' :
                  'bg-red-500/10 border-red-500/30 text-red-500'
                }`}>
                  <div className="text-3xl">
                    {auditResult.statusColor === 'green' ? '🟢' : auditResult.statusColor === 'yellow' ? '🟡' : '🔴'}
                  </div>
                  <div>
                    <div className="text-xs uppercase font-bold tracking-wider opacity-80">ចំណាត់ថ្នាក់ពាណិជ្ជកម្ម</div>
                    <div className="font-bold text-base">{auditResult.title}</div>
                  </div>
                </div>

                <div className={`p-4 rounded-xl border ${theme === 'dark' ? 'bg-[#0B0F17] border-slate-700' : 'bg-slate-50 border-slate-200'}`}>
                  <div className="text-xs font-bold text-slate-400 uppercase mb-1">📊 ការវិភាគស៊ីជម្រៅ៖</div>
                  <p className="text-sm leading-relaxed whitespace-pre-wrap">{auditResult.analysis}</p>
                </div>

                <div className={`p-4 rounded-xl border ${theme === 'dark' ? 'bg-blue-950/20 border-blue-900/50 text-blue-300' : 'bg-blue-50 border-blue-200 text-blue-800'}`}>
                  <div className="text-xs font-bold uppercase mb-1">💡 យោបល់ណែនាំសម្រាប់អ្នកគ្រប់គ្រង៖</div>
                  <p className="text-sm font-semibold">{auditResult.recommendation}</p>
                </div>
              </div>
            ) : (
              <div className="py-10 text-center text-red-500 font-medium">បរាជ័យក្នុងការទាញយកលទ្ធផលវិភាគ។</div>
            )}

            <div className="mt-6 flex justify-end">
              <button onClick={() => { if ('speechSynthesis' in window) window.speechSynthesis.cancel(); setIsAuditModalOpen(false); }} className="px-6 py-2.5 bg-slate-600 hover:bg-slate-700 text-white font-bold rounded-xl text-sm transition cursor-pointer">
                បិទ (Close)
              </button>
            </div>

          </div>
        </div>
      )}
      {/* ============================================== */}
      {/* 🌟 ផ្ទាំង Pop-up (Modal) ទំនើបសម្រាប់ Restart Placements */}
      {/* ============================================== */}
      {isRestartModalOpen && (
        <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className={`rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden flex flex-col p-6 text-center transform transition-all ${theme === 'dark' ? 'bg-[#0D1117] text-white border border-slate-700' : 'bg-white text-slate-900'}`}>
            
            {/* Icon ព្រមាន */}
            <div className="w-14 h-14 bg-red-100 text-red-600 rounded-full flex items-center justify-center text-2xl mx-auto mb-4 shadow-inner">
              🔄
            </div>

            <h3 className="text-lg font-bold mb-2">តើបងចង់ Restart ដែរឬទេ?</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-6 leading-relaxed">
              សកម្មភាពនេះនឹងកំណត់ការកំណត់ Placements ទាំងអស់ឱ្យត្រឡប់ទៅទម្រង់ដើម (Default) វិញ។
            </p>

            {/* ប៊ូតុងបញ្ជា */}
            <div className="flex gap-3">
              <button 
                type="button" 
                onClick={() => setIsRestartModalOpen(false)} 
                className={`flex-1 py-2.5 rounded-xl font-bold text-sm border transition cursor-pointer ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-slate-300 hover:bg-[#4E4F50]' : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'}`}
              >
                បោះបង់
              </button>
              
              <button 
                type="button" 
                onClick={() => {
                  localStorage.removeItem("placementType");
                  localStorage.removeItem("platforms");
                  localStorage.removeItem("detailedPlacements");
                  localStorage.removeItem("deviceType");

                  setPlacementType("ADVANTAGE");
                  setDeviceType("MOBILE"); 
                  setPlatforms({
                    facebook: true, 
                    instagram: false, 
                    audienceNetwork: false, 
                    messenger: true, 
                    whatsapp: false, 
                    threads: false
                  });
                  setDetailedPlacements({
                    fb_feed: true, fb_profile: true, ig_feed: true, ig_profile: true, fb_marketplace: true, fb_right_col: true, ig_explore: true, fb_business: true, threads_feed: true, fb_notifications: true,
                    ig_stories: true, fb_stories: true, msg_stories: true, ig_reels: true, fb_reels: true, wa_status: false,
                    instream_reels: true, fb_reels_ads: true,
                    fb_search: true, ig_search: true,
                    wa_messages: false,
                    an_native: true, an_rewarded: true
                  });

                  setIsRestartModalOpen(false);
                  alert("🔄 បាន Restart ការកំណត់ Placements ត្រឡប់ទៅទម្រង់ដើមវិញដោយជោគជ័យ!");
                }} 
                className="flex-1 py-2.5 rounded-xl font-bold text-sm text-white bg-red-600 hover:bg-red-700 transition shadow-sm cursor-pointer"
              >
                យល់ព្រម (OK)
              </button>
            </div>

          </div>
        </div>
      )}

      {/* ============================================== */}
      {/* 🌟 Custom Modal សម្រាប់ Boost រូបភាព និង វីដេអូ */}
      {/* ============================================== */}
      {presetModalOpen !== 'none' && (
        <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className={`rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden flex flex-col p-6 transform transition-all scale-100 ${theme === 'dark' ? 'bg-[#0D1117] text-white border border-slate-700' : 'bg-white text-slate-900'}`}>
            
            <div className="flex items-center gap-3 mb-3">
              <div className={`w-11 h-11 rounded-full flex items-center justify-center text-xl shrink-0 font-bold shadow-inner ${presetModalOpen === 'photo' ? 'bg-emerald-100 text-emerald-600' : 'bg-purple-100 text-purple-600'}`}>
                {presetModalOpen === 'photo' ? '🖼️' : '🎬'}
              </div>
              <div>
                <h3 className="font-bold text-[15px]">
                  {presetModalOpen === 'photo' ? 'កំណត់ស្តង់ដាររូបភាព' : 'កំណត់ស្តង់ដារវីដេអូ'}
                </h3>
                <p className="text-xs text-slate-400">អនុវត្តការកំណត់ Placements ស្វ័យប្រវត្តិ</p>
              </div>
            </div>

            <p className={`text-[13px] leading-relaxed mb-6 p-3.5 rounded-xl border ${theme === 'dark' ? 'bg-[#0B0F17] border-slate-700 text-slate-300' : 'bg-slate-50 border-slate-200 text-slate-600'}`}>
              តើបងពិតជាចង់រៀបចំការកំណត់ស្តង់ដារពិសេសសម្រាប់ <strong>{presetModalOpen === 'photo' ? 'ការ Boost រូបភាព' : 'ការ Boost វីដេអូ'}</strong> នេះមែនទេ?
            </p>

            <div className="flex gap-3 justify-end">
              <button 
                type="button" 
                onClick={() => setPresetModalOpen('none')} 
                className={`px-5 py-2.5 rounded-xl text-[13px] font-bold transition cursor-pointer border ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-slate-200 hover:bg-[#4E4F50]' : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'}`}
              >
                បោះបង់
              </button>
              
              <button 
                type="button" 
                onClick={() => {
                  if (presetModalOpen === 'photo') {
                    handleBoostPhotos();
                  } else {
                    handleBoostVideos();
                  }
                }} 
                className={`px-6 py-2.5 rounded-xl text-[13px] font-bold text-white transition shadow-md cursor-pointer ${presetModalOpen === 'photo' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-purple-600 hover:bg-purple-700'}`}
              >
                យល់ព្រម (OK)
              </button>
            </div>

          </div>
        </div>
      )}

      {/* 🌟 Custom Error Modal: ពេលចុច OK វានឹងបើកផ្ទាំង Meta Ads Manager ដូចរូបភាពទី ២ */}
      {customError && (
        <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className={`rounded-2xl shadow-2xl w-full max-w-md overflow-hidden flex flex-col p-6 text-center ${theme === 'dark' ? 'bg-[#0D1117] text-white border border-slate-700' : 'bg-white text-slate-900'}`}>
            
            <div className="w-14 h-14 bg-red-100 text-red-600 rounded-full flex items-center justify-center text-2xl mx-auto mb-4 shadow-inner">
              ⚠️
            </div>

            <h3 className="text-lg font-bold mb-2">តម្រូវឱ្យកែសម្រួលការផ្សាយពាណិជ្ជកម្ម</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-6 leading-relaxed whitespace-pre-wrap">
              {customError}
            </p>

            <div className="flex flex-col gap-2.5">
              {errorActionUrl && (
                <a 
                  href={errorActionUrl} 
                  target="_blank" 
                  rel="noopener noreferrer"
                  onClick={() => { setCustomError(null); setErrorActionUrl(null); }}
                  className="w-full py-3 rounded-xl font-bold text-sm text-white bg-[#1877F2] hover:bg-blue-600 transition shadow-md flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>✅</span> <span>OK (បើកទៅកាន់ Meta Ads Manager)</span>
                </a>
              )}

              <button 
                type="button" 
                onClick={() => { setCustomError(null); setErrorActionUrl(null); }} 
                className={`w-full py-2.5 rounded-xl font-bold text-sm border transition cursor-pointer ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-slate-300 hover:bg-[#4E4F50]' : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'}`}
              >
                បោះបង់ (Cancel)
              </button>
            </div>

          </div>
        </div>
      )}
      {/* 🌟 Footer Section (មានភ្ជាប់ Privacy Policy & Terms) */}
      <footer className={`mt-auto py-8 px-4 sm:px-8 border-t text-center transition-colors ${
        theme === 'dark' 
          ? 'bg-[#0B0F17] border-slate-800 text-slate-400' 
          : 'bg-white border-slate-200 text-slate-500'
      }`}>
        <div className="max-w-[1400px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          
          {/* Copyright */}
          <div className="text-xs sm:text-sm font-medium">
            © 2026 Ads Manager Pro (UrbanGarbs). All rights reserved.
          </div>

          {/* Policy Links */}
          <div className="flex items-center gap-6 text-xs sm:text-sm font-semibold">
            <a 
              href="/privacy-policy" 
              target="_blank" 
              rel="noopener noreferrer"
              className="hover:text-blue-600 transition underline cursor-pointer"
            >
              Privacy Policy
            </a>
            <span className="opacity-40">|</span>
            <a 
              href="/terms" 
              target="_blank" 
              rel="noopener noreferrer"
              className="hover:text-blue-600 transition underline cursor-pointer"
            >
              Terms of Service
            </a>
          </div>
        </div>
      </footer>
      {/* ============================================== */}
      {/* 🌟 Custom Modern Delete Confirmation Modal     */}
      {/* ============================================== */}
      {isDeleteModalOpen && (
        <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className={`rounded-2xl shadow-2xl w-full max-w-md overflow-hidden flex flex-col p-6 text-center ${theme === 'dark' ? 'bg-[#0D1117] text-white border border-slate-700' : 'bg-white text-slate-900'}`}>
            
            <div className="w-14 h-14 bg-red-100 text-red-600 rounded-full flex items-center justify-center text-2xl mx-auto mb-4 shadow-inner">
              🗑️
            </div>

            <h3 className="text-lg font-bold mb-2">តើបងពិតជាចង់លុបមែនទេ?</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-6 leading-relaxed">
              យុទ្ធនាការចំនួន <strong className="text-red-500 font-bold">{selectedCampaigns.length}</strong> ដែលបានជ្រើសរើសនឹងត្រូវលុបចេញពី Facebook Ads Manager ទាំងស្រុង។ សកម្មភាពនេះមិនអាច វេញត្រឡប់ក្រោយវិញបានទេ។
            </p>

            <div className="flex gap-3">
              <button 
                type="button" 
                disabled={isDeleting}
                onClick={() => setIsDeleteModalOpen(false)} 
                className={`flex-1 py-2.5 rounded-xl font-bold text-sm border transition cursor-pointer ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-slate-300 hover:bg-[#4E4F50]' : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'}`}
              >
                បោះបង់ (Cancel)
              </button>
              <button 
                type="button" 
                disabled={isDeleting}
                onClick={async () => {
                  setIsDeleting(true);
                  try {
                    const token = isFbConnected ? 'server' : '';
                    if (!token) {
                      throw new Error("រកមិនឃើញ Token ទេ សូម Login ម្ដងទៀត។");
                    }

                    for (const campaignId of selectedCampaigns) {
                      const res = await authFetch(`/api/campaigns?id=${campaignId}`, {
                        method: 'DELETE',
                        headers: {
                          'Content-Type': 'application/json',
                          'x-fb-access-token': token,
                        }
                      });
                      const data = await res.json();
                      if (!data.success) {
                        throw new Error(data.error || "លុបមិនបានសម្រេច");
                      }
                    }

                    setIsDeleteModalOpen(false);
                    // 🌟 បើកផ្ទាំង Success Modal ទំនើបជំនួសឱ្យការប្រើ alert() ធម្មតា
                    setIsDeleteSuccessModal(true);
                    fetchCampaigns(); 
                    setSelectedCampaigns([]); 
                  } catch (error: any) {
                    alert("❌ មានបញ្ហាក្នុងការលុប: " + error.message);
                  } finally {
                    setIsDeleting(false);
                  }
                }} 
                className="flex-1 py-2.5 rounded-xl font-bold text-sm text-white bg-red-600 hover:bg-red-700 transition shadow-sm cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {isDeleting ? (
                  <><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div><span>កំពុងលុប...</span></>
                ) : (
                  <span>យល់ព្រមលុប (Delete)</span>
                )}
              </button>
            </div>

          </div>
        </div>
        
      )}
      {/* ============================================== */}
      {/* 🌟 Custom Modern Delete Success Modal          */}
      {/* ============================================== */}
      {isDeleteSuccessModal && (
        <div className="fixed inset-0 z-[999999] flex items-center justify-center bg-black/80 backdrop-blur-xl p-4 animate-in fade-in zoom-in-95 duration-200">
          <div className={`relative rounded-3xl shadow-2xl w-full max-w-sm overflow-hidden flex flex-col p-6 sm:p-8 text-center border ${
            theme === 'dark' 
              ? 'bg-[#0D1117] text-white border-emerald-500/30 shadow-[0_20px_60px_rgba(16,185,129,0.25)]' 
              : 'bg-white text-slate-900 border-emerald-200 shadow-[0_20px_60px_rgba(16,185,129,0.15)]'
          }`}>
            <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-500"></div>
            
            {/* Glowing Success Radar Pulse */}
            <div className="relative w-16 h-16 mx-auto mb-4 flex items-center justify-center">
              <div className="absolute inset-0 rounded-2xl bg-emerald-500/20 animate-ping opacity-60"></div>
              <div className="relative z-10 w-16 h-16 bg-gradient-to-br from-emerald-500/20 via-teal-500/10 to-transparent border border-emerald-500/30 text-emerald-500 rounded-2xl flex items-center justify-center text-3xl font-black shadow-lg shadow-emerald-500/20">
                ✓
              </div>
            </div>

            <h3 className="text-xl font-black mb-2">លុបបានជោគជ័យ!</h3>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mb-6 leading-relaxed">
              ទិន្នន័យដែលបានជ្រើសរើសត្រូវបានលុបចេញពី Facebook Ads Manager ដោយជោគជ័យ ១០០%។
            </p>

            <button
              type="button"
              onClick={() => setIsDeleteSuccessModal(false)}
              className="btn-shimmer w-full py-3 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-sm transition shadow-lg shadow-emerald-600/30 cursor-pointer"
            >
              យល់ព្រម (OK)
            </button>

          </div>
        </div>
      )}
      
      {/* 🌟 Popup ជូនដំណឹងដល់ Client ពេលគណនីជិតផុតកំណត់ ឬផុតកំណត់ */}
      {showExpiryAlertModal && clientExpiryDaysLeftModal !== null && !isAdmin && (
        <div className="fixed inset-0 z-[999999] flex items-center justify-center bg-black/70 backdrop-blur-md p-4 animate-in fade-in duration-300">
          <div className={`rounded-3xl max-w-md w-full p-6 shadow-2xl border text-center transform transition-all scale-100 ${
            theme === 'dark' ? 'bg-[#0D1117] border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-900'
          }`}>
            
            <div className="w-16 h-16 bg-amber-100 text-amber-600 rounded-full flex items-center justify-center text-3xl mx-auto mb-4 shadow-inner animate-bounce">
              ⚠️
            </div>

            <h3 className="text-xl font-black mb-2">
              {clientExpiryDaysLeftModal < 0 ? "គណនីរបស់អ្នកបានផុតកំណត់សេវាហើយ!" : "សេចក្តីជូនដំណឹងផុតកំណត់សេវា!"}
            </h3>
            
            <p className="text-sm text-slate-500 dark:text-slate-400 mb-6 leading-relaxed">
              {clientExpiryDaysLeftModal < 0 
                ? `គណនីប្រើប្រាស់ប្រព័ន្ធរបស់អ្នកបានផុតកំណត់ចំនួន ${Math.abs(clientExpiryDaysLeftModal)} ថ្ងៃមុនហើយ។ សូមធ្វើការទូទាត់ប្រាក់បន្តសេវាកម្មជាបន្ទាន់ដើម្បីបន្តប្រើប្រាស់។`
                : `គណនីប្រើប្រាស់ប្រព័ន្ធ Ads Manager Pro របស់អ្នកនឹងត្រូវផុតកំណត់ក្នុងរយៈពេល ${clientExpiryDaysLeftModal} ថ្ងៃទៀត។ សូមធ្វើការទូទាត់ប្រាក់បន្តសេវាកម្មជាបន្ទាន់ ដើម្បីជៀសវាងការផ្អាកដំណើរការគណនី។`}
            </p>

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setShowExpiryAlertModal(false);
                  setActiveTab("PAYMENTS"); // 👈 Load ទៅកាន់ Tab ទូទាត់ Payment ស្វ័យប្រវត្តិ
                  if (typeof window !== "undefined") {
                    localStorage.setItem("activeTab", "PAYMENTS");
                  }
                }}
                className="w-full py-3.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 text-white font-bold text-sm transition shadow-lg shadow-orange-500/20 cursor-pointer flex items-center justify-center gap-2"
              >
                <span>💳</span> <span>ទៅកាន់ទំព័រទូទាត់ប្រាក់ (Payments)</span>
              </button>

              {/* 🌟 ប៊ូតុង Close នេះនឹងលាក់បាត់អត់ឱ្យឃើញទេ បើសិនជាថ្ងៃផុតកំណត់តិចជាង ០ (ផុតកំណត់បាត់ហើយ) */}
              {clientExpiryDaysLeftModal >= 0 && (
                <button
                  type="button"
                  onClick={() => setShowExpiryAlertModal(false)}
                  className={`w-full py-2.5 rounded-xl font-bold text-xs border transition cursor-pointer ${
                    theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-slate-300 hover:bg-[#4E4F50]' : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  បិទជាបណ្ដោះអាសន្ន (Close)
                </button>
              )}
            </div>

          </div>
        </div>
      )}
      {/* 🌟 ផ្ទាំង Pop-up ទំនើបសម្រាប់កែប្រែប្រាក់ចំណូលសរុប (Revenue Modal) */}
      {isRevenueModalOpen && (
        <div className="fixed inset-0 z-[999999] flex items-center justify-center bg-black/75 backdrop-blur-md p-4 animate-in fade-in zoom-in-95 duration-200">
          <div className={`rounded-3xl max-w-sm w-full p-6 shadow-2xl border text-center transform transition-all ${
            theme === 'dark' ? 'bg-[#0D1117] border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-900'
          }`}>
            
            <div className="w-14 h-14 bg-gradient-to-br from-amber-500 to-orange-600 rounded-2xl flex items-center justify-center text-white text-2xl mx-auto mb-4 shadow-lg shadow-orange-500/20">
              ✏️
            </div>

            <h3 className="text-lg font-black mb-1">កែប្រែប្រាក់ចំណូលសរុប</h3>
            <p className="text-xs text-slate-400 mb-5">បញ្ចូលទឹកប្រាក់ចំណូលសរុបថ្មី (រួមទាំងការ Discount)</p>

            <div className="relative mb-6">
              <span className="absolute left-4 top-3.5 text-emerald-500 font-black text-base">$</span>
              <input 
                type="number" 
                step="0.01"
                value={customRevenueInput} 
                onChange={(e) => setCustomRevenueInput(e.target.value)} 
                placeholder="0.00"
                className={`w-full pl-9 pr-4 py-3 rounded-2xl border text-base outline-none font-black text-emerald-500 shadow-inner ${
                  theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
                }`}
                autoFocus
              />
            </div>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setIsRevenueModalOpen(false)}
                className={`flex-1 py-3 rounded-xl font-bold text-xs border transition cursor-pointer ${
                  theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-slate-300 hover:bg-[#4E4F50]' : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'
                }`}
              >
                បោះបង់
              </button>

              <button
                type="button"
                onClick={() => {
                  if (customRevenueInput !== "" && !isNaN(Number(customRevenueInput))) {
                    localStorage.setItem("admin_custom_revenue", customRevenueInput);
                    setIsRevenueModalOpen(false);
                    showToast("✅ បានកែប្រែប្រាក់ចំណូលសរុបដោយជោគជ័យ!", "success");
                    setTimeout(() => window.location.reload(), 500); // Refresh ឱ្យបង្ហាញតម្លៃថ្មី
                  } else {
                    alert("⚠️ សូមបញ្ចូលទឹកប្រាក់ឱ្យបានត្រឹមត្រូវ!");
                  }
                }}
                className="flex-1 py-3 rounded-xl font-bold text-xs text-white bg-blue-600 hover:bg-blue-700 transition shadow-md cursor-pointer"
              >
                ✓ រក្សាទុក
              </button>
            </div>

          </div>
        </div>
      )}
      {/* ========================================================= */}
      {/* 🌟 ផ្ទាំង Pop-up (Top-up) Duplicate Campaign (Clone ទាំងមូល 100%) */}
      {/* ========================================================= */}
      {isAdDuplicateModalOpen && (
        <div className="fixed inset-0 z-[99990] flex items-center justify-center bg-black/80 backdrop-blur-xl p-3 sm:p-5 animate-in fade-in zoom-in-95 duration-200">
          <div className={`rounded-3xl max-w-4xl w-full p-5 sm:p-7 shadow-2xl border flex flex-col max-h-[92vh] overflow-hidden relative ${
            theme === 'dark' ? 'bg-[#0D1117] border-purple-500/30 text-white shadow-[0_25px_70px_rgba(168,85,247,0.25)]' : 'bg-white border-purple-200 text-slate-900 shadow-[0_25px_70px_rgba(168,85,247,0.15)]'
          }`}>
            {/* Top Radiant Gradient Line */}
            <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-purple-500 via-indigo-500 to-blue-500"></div>

            {/* Modal Header */}
            <div className="flex justify-between items-center mb-4 border-b pb-3.5 dark:border-slate-800 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-purple-500/15 border border-purple-500/30 text-purple-400 flex items-center justify-center text-xl shrink-0 shadow-md shadow-purple-500/10">
                  📄
                </div>
                <div>
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-purple-500/10 text-purple-400 border border-purple-500/20">
                      🚀 Cyber Bento Clone
                    </span>
                  </div>
                  <h3 className="font-black text-base sm:text-lg flex items-center gap-2 tracking-tight">
                    ផ្ទៀងផ្ទាត់ និង Duplicate Campaign (Clone ទាំងមូល 100%)
                  </h3>
                  <p className="text-xs text-slate-400">ទិន្នន័យ និងការកំណត់ទាំងអស់ត្រូវបានទាញយកមកដូច UI ដើម លោកអ្នកអាចកែសម្រួលបាន</p>
                </div>
              </div>
              <button 
                type="button" 
                onClick={() => setIsAdDuplicateModalOpen(false)} 
                className="w-9 h-9 rounded-2xl bg-slate-100 dark:bg-slate-800/80 hover:bg-rose-500/20 hover:text-rose-400 border border-transparent hover:border-rose-500/30 flex items-center justify-center font-bold text-slate-400 cursor-pointer transition-all"
              >
                ✕
              </button>
            </div>

            {/* Scrollable Form Container */}
            <div className="flex-1 overflow-y-auto custom-scrollbar space-y-6 pr-2 mb-4 text-xs">
              
              {/* 1. Campaign Details */}
              <div className={`p-5 rounded-2xl border space-y-4 ${theme === 'dark' ? 'bg-[#0B0F17] border-slate-700' : 'bg-slate-50 border-slate-200'}`}>
                <div className="font-bold text-sm text-blue-600 dark:text-blue-400 flex items-center gap-1.5 border-b pb-2 dark:border-slate-800">
                  <span>📁</span> 1. Campaign Details
                </div>
                <div>
                  <label className="block text-slate-400 font-bold mb-1.5">{lang === 'kh' ? 'ឈ្មោះយុទ្ធនាការ' : 'Campaign Name'}</label>
                  <input 
                    type="text" 
                    value={campaignName}
                    onChange={(e) => saveParam("campaignName", e.target.value, setCampaignName)}
                    className={`w-full font-bold p-3 rounded-xl border outline-none text-sm ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900'}`}
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-slate-400 font-bold mb-1.5">{lang === 'kh' ? 'ទឹកលុយចំណាយ' : 'Budget Strategy'}</label>
                    <select 
                      value={budgetType} 
                      onChange={(e) => saveParam("budgetType", e.target.value, setBudgetType)} 
                      className={`w-full p-3 rounded-xl border outline-none font-semibold text-xs ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900'}`}
                    >
                      <option value="DAILY">Daily budget</option>
                      <option value="LIFETIME">Lifetime budget</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-400 font-bold mb-1.5">Budget ($)</label>
                    <input 
                      type="number" 
                      step="0.5"
                      value={budget}
                      onChange={(e) => saveParam("budget", e.target.value, setBudget)}
                      className={`w-full font-bold p-3 rounded-xl border outline-none text-sm text-emerald-500 ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900'}`}
                    />
                  </div>
                </div>
              </div>

              {/* 2. Ad Set (Targeting & Placements) - ដំណើរការ 100% ដូច UI ដើម */}
              <div className={`p-5 rounded-2xl border space-y-4 ${theme === 'dark' ? 'bg-[#0B0F17] border-slate-700' : 'bg-slate-50 border-slate-200'}`}>
                <div className="font-bold text-sm text-indigo-600 dark:text-indigo-400 flex items-center gap-1.5 border-b pb-2 dark:border-slate-800">
                  <span>🎯</span> 2. Ad Set (Targeting & Placements)
                </div>
                <div>
                  <label className="block text-slate-400 font-bold mb-1.5">Ad set name</label>
                  <input 
                    type="text" 
                    value={adsetName}
                    onChange={(e) => saveParam("adsetName", e.target.value, setAdsetName)}
                    className={`w-full font-semibold p-3 rounded-xl border outline-none text-sm ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900'}`}
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-slate-400 font-bold mb-1.5">Locations</label>
                    <select value={location} onChange={(e) => saveParam("location", e.target.value, setLocation)} className={`w-full p-3 rounded-xl border outline-none font-medium text-xs cursor-pointer ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900'}`}>
                      <option value="CAMBODIA">📍 ទូទាំងប្រទេសកម្ពុជា</option>
                      <option value="PHNOM_PENH">🏙️ រាជធានីភ្នំពេញ</option>
                      <option value="SIEM_REAP">🏛️ ខេត្តសៀមរាប</option>
                      <option value="BATTAMBANG">🌾 ខេត្តបាត់ដំបង</option>
                      <option value="SIANOUKVILLE">🌊 ខេត្តព្រះសីហនុ</option>
                      <option value="KAMPOT">🌴 ខេត្តកំពត</option>
                      <option value="KAMPONG_CHAM">🌳 ខេត្តកំពង់ចាម</option>
                      <option value="KAMPONG_SPEU">⛰️ ខេត្តកំពង់ស្ពឺ</option>
                      <option value="KAMPONG_THOM">🌾 ខេត្តកំពង់ធំ</option>
                      <option value="KANDAL">🏘️ ខេត្តកណ្ដាល</option>
                      <option value="KOH_KONG">🏝️ ខេត្តកោះកុង</option>
                      <option value="KRATIE">🌿 ខេត្តក្រចេះ</option>
                      <option value="MONDUL_KIRI">🌲 ខេត្តមណ្ឌលគីរី</option>
                      <option value="PREY_VENG">🌾 ខេត្តព្រៃវែង</option>
                      <option value="PURSAT">🏞️ ខេត្តពោធិ៍សាត់</option>
                      <option value="RATANAK_KIRI">🌲 ខេត្តរតនគីរី</option>
                      <option value="STUNG_TRENG">🌊 ខេត្តស្ទឹងត្រែង</option>
                      <option value="SVAY_RIENG">🛣️ ខេត្តស្វាយរៀង</option>
                      <option value="TAKEV">🏺 ខេត្តតាកែវ</option>
                      <option value="ODOR_MEANCHEY">🌳 ខេត្តឧត្តរមានជ័យ</option>
                      <option value="KEP">🏖️ ខេត្តកែប</option>
                      <option value="PAILIN">💎 ខេត្តប៉ៃលិន</option>
                      <option value="PREAH_VIHEAR">🏛️ ខេត្តព្រះវិហារ</option>
                      <option value="TBONG_KHMUM">🌴 ខេត្តត្បូងឃ្មុំ</option>
                      <option value="BANTEAY_MEANCHEY">🌾 ខេត្តបន្ទាយមានជ័យ</option>
                      <option value="KAMPONG_CHHNANG">🏺 ខេត្តកំពង់ឆ្នាំង</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-400 font-bold mb-1.5">Gender</label>
                    <select value={gender} onChange={(e) => saveParam("gender", e.target.value, setGender)} className={`w-full p-3 rounded-xl border outline-none font-medium text-xs cursor-pointer ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900'}`}>
                      <option value="ALL">All genders</option>
                      <option value="MALE">Men</option>
                      <option value="FEMALE">Women</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-slate-400 font-bold mb-1.5">Age Range</label>
                  <div className="flex items-center gap-3">
                    <input type="number" value={ageMin} onChange={(e) => saveParam("ageMin", e.target.value, setAgeMin)} className={`w-full p-3 rounded-xl border text-center font-bold ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900'}`} />
                    <span className="text-slate-400 font-bold">ដល់</span>
                    <input type="number" value={ageMax} onChange={(e) => saveParam("ageMax", e.target.value, setAgeMax)} className={`w-full p-3 rounded-xl border text-center font-bold ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900'}`} />
                  </div>
                </div>

                {/* 🌟 ផ្នែក Detailed Targeting ដែលភ្ជាប់ API ពិតប្រាកដ */}
                <div>
                  <label className="block text-slate-400 font-bold mb-1.5">Detailed Targeting (Interests)</label>
                  <div className="flex gap-2 mb-2 flex-wrap sm:flex-nowrap">
                    <input 
                      type="text" 
                      value={interestQuery}
                      onChange={(e) => {
                        setInterestQuery(e.target.value);
                        localStorage.setItem("interestQuery", e.target.value);
                      }}
                      placeholder="Search interests (e.g. Shoes, Footwear)..."
                      className={`w-full p-2.5 rounded-xl border text-xs outline-none focus:border-blue-500 font-medium ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white placeholder-slate-400' : 'bg-white border-slate-300 text-slate-900'}`}
                    />
                    <button 
                      type="button" 
                      onClick={async () => {
                        if (!interestQuery.trim()) { alert("⚠️ សូមវាយពាក្យគន្លឹះចូលក្នុងប្រអប់ជាមុនសិន!"); return; }
                        try {
                          const res = await authFetch(`/api/interests?q=${encodeURIComponent(interestQuery)}`);
                          const result = await res.json();
                          if (result.success && result.data.length > 0) {
                            const proKeywords = result.data.map((item: any) => item.name).join(", ");
                            setTargeting(proKeywords);
                            localStorage.setItem("targeting", proKeywords);
                            alert(`🔥 ទាញយក AI Pro - Fill ចំនួន ${result.data.length} ដោយជោគជ័យ!`);
                          } else { alert("⚠️ រកមិនឃើញទិន្នន័យទេ: " + (result.error || "Unknown error")); }
                        } catch (err) { console.error("Error:", err); }
                      }}
                      className="px-4 py-2 bg-emerald-600 text-white rounded-xl text-xs font-bold hover:bg-emerald-700 shrink-0 cursor-pointer shadow-xs"
                    >
                      AI Pro-Fill
                    </button>
                    <button 
                      type="button" 
                      onClick={() => { setTargeting(""); localStorage.removeItem("targeting"); }}
                      className="px-4 py-2 bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold shrink-0 cursor-pointer hover:bg-slate-300 dark:hover:bg-slate-600"
                    >
                      Clear
                    </button>
                  </div>
                  <textarea 
                    rows={3}
                    value={targeting}
                    onChange={(e) => { setTargeting(e.target.value); localStorage.setItem("targeting", e.target.value); }}
                    className={`w-full p-3 rounded-xl border outline-none font-medium text-xs resize-y shadow-inner focus:border-blue-500 ${theme === 'dark' ? 'bg-[#0B0F17] border-slate-700 text-slate-200 placeholder-slate-500' : 'bg-slate-50 border-slate-300 text-slate-700'}`}
                  />
                </div>

                {/* 🌟 ផ្នែក Placements ពេញលេញ 100% (មាន Toggle លាក់/បង្ហាញ និងប៊ូតុងកំណត់ស្តង់ដារ) */}
                <div className={`border rounded-xl overflow-visible mt-2 flex-1 ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>
                      
                  {/* Placements Dropdown Header ជាមួយនឹង Smart Presets ធំជាងមុន */}
                  <div className={`p-3.5 border-b flex flex-wrap justify-between items-center select-none transition-colors gap-3 ${theme === 'dark' ? 'bg-[#1C2128] border-slate-700 text-white' : 'bg-slate-100 border-slate-200 text-slate-800'}`}>
                    
                    <div onClick={() => setShowPlacementsSection(!showPlacementsSection)} className="flex items-center gap-2 cursor-pointer">
                      <label className="block text-[14px] font-extrabold cursor-pointer tracking-wide">
                        📍 Placements
                      </label>
                    </div>
                    
                    <div className="flex items-center gap-3">
                      
                      {/* 🌟 ប៊ូតុង Boost រូបភាព (ទំហំធំ) */}
                      <button 
                        type="button"
                        onClick={(e) => { e.stopPropagation(); setPresetModalOpen('photo'); }}
                        className="px-5 py-2 min-w-[120px] justify-center rounded-xl text-[13px] font-bold text-white bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 transition-all shadow-md shadow-emerald-500/20 flex items-center gap-2 cursor-pointer transform hover:scale-[1.03] active:scale-95"
                      >
                        <span className="text-[15px] leading-none drop-shadow-sm">🖼️</span> 
                        <span className="tracking-wide">រូបភាព</span>
                      </button>

                      {/* 🌟 ប៊ូតុង Boost វីដេអូ (ទំហំធំ) */}
                      <button 
                        type="button"
                        onClick={(e) => { e.stopPropagation(); setPresetModalOpen('video'); }}
                        className="px-5 py-2 min-w-[120px] justify-center rounded-xl text-[13px] font-bold text-white bg-gradient-to-r from-purple-500 to-indigo-500 hover:from-purple-600 hover:to-indigo-600 transition-all shadow-md shadow-purple-500/20 flex items-center gap-2 cursor-pointer transform hover:scale-[1.03] active:scale-95"
                      >
                        <span className="text-[15px] leading-none drop-shadow-sm">🎬</span> 
                        <span className="tracking-wide">វីដេអូ</span>
                      </button>

                      <button 
                        type="button" 
                        onClick={() => setShowPlacementsSection(!showPlacementsSection)}
                        className="text-xs font-bold text-blue-600 hover:text-blue-700 hover:underline flex items-center gap-1 cursor-pointer ml-1 transition-colors"
                      >
                        {showPlacementsSection ? "▲ លាក់" : "⚙️ បើកមើល"}
                      </button>
                    </div>

                  </div>

                  {showPlacementsSection && (
                    <div className={`p-4 flex flex-col gap-4 animate-in slide-in-from-top-2 duration-200 ${theme === 'dark' ? 'bg-[#0D1117]' : 'bg-white'}`}>
                      <select 
                        value={placementType} 
                        onChange={(e) => setPlacementType(e.target.value)} 
                        className={`w-full border rounded-xl p-3 outline-none font-semibold text-sm ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900'}`}
                      >
                        <option value="ADVANTAGE">✨ Advantage+ placements</option>
                        <option value="MANUAL">⚙️ Manual placements</option>
                    </select>

                      {placementType === "MANUAL" && (
                        <div className={`flex flex-col gap-4 pt-4 border-t animate-in fade-in text-sm ${theme === 'dark' ? 'border-slate-700' : 'border-slate-100'}`}>
                          
                          {/* Devices and OS */}
                          <div className={`rounded-xl border shadow-sm transition-all ${theme === 'dark' ? 'bg-[#0B0F17] border-slate-700' : 'bg-slate-50 border-slate-200'}`}>
                            <div className="flex justify-between items-center p-3.5 cursor-pointer select-none" onClick={() => setShowDevices(!showDevices)}>
                                <h4 className={`font-bold ${theme === 'dark' ? 'text-slate-200' : 'text-slate-700'}`}>Devices and operating systems</h4>
                                <span className="text-slate-500 font-black text-xs">{showDevices ? '▲' : '▼'}</span>
                            </div>
                            
                            {showDevices && (
                                <div className="flex flex-col gap-3 px-3.5 pb-4 animate-in fade-in slide-in-from-top-2">
                                  <select value={deviceType} onChange={(e) => setDeviceType(e.target.value)} className={`w-full border rounded-xl p-2.5 outline-none cursor-pointer shadow-sm ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-700'}`}>
                                      <option value="ALL">All devices (recommended)</option>
                                      <option value="MOBILE">Mobile</option>
                                      <option value="DESKTOP">Desktop</option>
                                  </select>
                                  <select value={osType} onChange={(e) => setOsType(e.target.value)} className={`w-full border rounded-xl p-2.5 outline-none cursor-pointer shadow-sm ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-700'}`}>
                                      <option value="ALL">All mobile devices</option>
                                      <option value="ANDROID">Android devices only</option>
                                      <option value="IOS">iOS devices only</option>
                                      <option value="FEATURE">Feature phones only</option>
                                  </select>
                                  <label className={`flex items-center gap-2 mt-1 cursor-pointer font-medium select-none ${theme === 'dark' ? 'text-slate-300' : 'text-slate-700'}`}>
                                      <input 
                                        type="checkbox" 
                                        checked={wifiOnly} 
                                        onChange={(e) => { 
                                          setWifiOnly(e.target.checked); 
                                          localStorage.setItem("wifiOnly", String(e.target.checked)); 
                                        }} 
                                        className={`w-4 h-4 rounded text-blue-600 focus:ring-blue-500 cursor-pointer ${theme === 'dark' ? 'border-slate-600 bg-[#1C2128]' : 'border-slate-300'}`} 
                                      /> 
                                      Only when connected to Wi-Fi
                                  </label>
                                </div>
                            )}
                          </div>

                          {/* Platforms */}
                          <div className={`border rounded-xl shadow-sm transition-all ${theme === 'dark' ? 'bg-[#0D1117] border-slate-700' : 'bg-white border-slate-200'}`}>
                            <div className={`p-3.5 font-bold flex justify-between cursor-pointer select-none ${theme === 'dark' ? 'bg-[#1C2128] text-slate-200' : 'bg-slate-50 text-slate-700'}`} onClick={() => setShowPlatforms(!showPlatforms)}>
                                Platforms <span className="text-slate-500 font-black text-xs">{showPlatforms ? '▲' : '▼'}</span>
                            </div>
                            
                            {showPlatforms && (
                              <div className={`p-4 grid grid-cols-2 gap-y-4 gap-x-2 font-medium animate-in fade-in slide-in-from-top-2 ${theme === 'dark' ? 'text-slate-300' : 'text-slate-700'}`}>
                                <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={platforms.facebook} onChange={() => handlePlatformChange('facebook')} className="w-4 h-4 text-blue-600 rounded border-slate-500" /> Facebook</label>
                                <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={platforms.instagram} onChange={() => handlePlatformChange('instagram')} className="w-4 h-4 text-blue-600 rounded border-slate-500" /> Instagram</label>
                                <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={platforms.audienceNetwork} onChange={() => handlePlatformChange('audienceNetwork')} className="w-4 h-4 text-blue-600 rounded border-slate-500" /> Audience Network</label>
                                <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={platforms.messenger} onChange={() => handlePlatformChange('messenger')} className="w-4 h-4 text-blue-600 rounded border-slate-500" /> Messenger</label>
                                <label className="flex items-center gap-2 cursor-not-allowed opacity-40"><input type="checkbox" disabled checked={false} className="w-4 h-4 rounded border-slate-500 bg-slate-500/20" /> WhatsApp</label>
                                <label className="flex items-center gap-2 cursor-not-allowed opacity-40"><input type="checkbox" disabled checked={false} className="w-4 h-4 rounded border-slate-500 bg-slate-500/20" /> Threads</label>
                              </div>
                            )}
                          </div>

                          {/* Placement Controls */}
                          <div className={`border rounded-xl shadow-sm mb-2 transition-all ${theme === 'dark' ? 'bg-[#0D1117] border-slate-700' : 'bg-white border-slate-200'}`}>
                            <div className={`p-3.5 font-bold flex justify-between items-center cursor-pointer select-none ${theme === 'dark' ? 'bg-[#1C2128] text-slate-200' : 'bg-slate-50 text-slate-700'}`} onClick={() => setShowPlacementCtrls(!showPlacementCtrls)}>
                                <span className="flex items-center gap-1">Placement controls <span className="w-3.5 h-3.5 rounded-full bg-slate-400 text-[9px] flex items-center justify-center font-bold text-white">i</span></span>
                                <span className="text-slate-500 font-black text-xs">{showPlacementCtrls ? '▲' : '▼'}</span>
                            </div>
                            
                            {showPlacementCtrls && (
                              <div className={`flex flex-col divide-y animate-in fade-in slide-in-from-top-2 ${theme === 'dark' ? 'divide-slate-700' : 'divide-slate-100'}`}>
                                
                                {/* Feeds */}
                                <div>
                                    <div className={`p-3.5 flex justify-between items-center transition-colors ${theme === 'dark' ? 'hover:bg-[#1C2128]' : 'hover:bg-slate-50'}`}>
                                      <div className="flex items-center gap-3">
                                        <input type="checkbox" checked={isGroupChecked('feeds')} onChange={(e) => handleGroupToggle('feeds', e.target.checked)} className="w-4 h-4 text-blue-600 rounded border-slate-500 cursor-pointer" />
                                        <span className={`font-semibold cursor-pointer select-none ${theme === 'dark' ? 'text-slate-200' : 'text-slate-700'}`} onClick={() => toggleAccordion('feeds')}>🪟 Feeds</span>
                                      </div>
                                      <div className="cursor-pointer px-2" onClick={() => toggleAccordion('feeds')}>
                                        <span className="text-slate-500 font-black text-[10px]">{expandedPlacements.feeds ? '▲' : '▼'}</span>
                                      </div>
                                    </div>
                                    {expandedPlacements.feeds && (
                                      <div className={`px-10 pb-4 pt-2 flex flex-col gap-3.5 text-[13px] font-medium ${theme === 'dark' ? 'bg-[#0B0F17] text-slate-400' : 'bg-slate-50/50 text-slate-600'}`}>
                                        <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.fb_feed} onChange={()=>handleDetailedPlacementChange('fb_feed')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Facebook Feed</label>
                                        <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.fb_profile} onChange={()=>handleDetailedPlacementChange('fb_profile')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Facebook profile feed</label>
                                        <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.ig_feed} onChange={()=>handleDetailedPlacementChange('ig_feed')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Instagram feed</label>
                                        <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.ig_profile} onChange={()=>handleDetailedPlacementChange('ig_profile')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Instagram profile feed</label>
                                        <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.fb_marketplace} onChange={()=>handleDetailedPlacementChange('fb_marketplace')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Facebook Marketplace</label>
                                        <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.fb_right_col} onChange={()=>handleDetailedPlacementChange('fb_right_col')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Facebook right column</label>
                                        <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.ig_explore} onChange={()=>handleDetailedPlacementChange('ig_explore')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Instagram Explore home</label>
                                        <label className="flex items-center gap-3 cursor-pointer opacity-50"><input type="checkbox" disabled checked={detailedPlacements.fb_business} className="w-4 h-4 rounded border-slate-500 bg-slate-500/20" /> Facebook Business Explore</label>
                                        <label className="flex items-center gap-3 cursor-pointer opacity-50"><input type="checkbox" disabled checked={detailedPlacements.threads_feed} className="w-4 h-4 rounded border-slate-500 bg-slate-500/20" /> Threads feed</label>
                                        <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.fb_notifications} onChange={()=>handleDetailedPlacementChange('fb_notifications')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Facebook Notifications</label>
                                      </div>
                                    )}
                                </div>

                                {/* Stories, Status, Reels */}
                                <div>
                                    <div className={`p-3.5 flex justify-between items-center transition-colors ${theme === 'dark' ? 'hover:bg-[#1C2128]' : 'hover:bg-slate-50'}`}>
                                      <div className="flex items-center gap-3">
                                        <input type="checkbox" checked={isGroupChecked('stories')} onChange={(e) => handleGroupToggle('stories', e.target.checked)} className="w-4 h-4 text-blue-600 rounded border-slate-500 cursor-pointer" />
                                        <span className={`font-semibold cursor-pointer select-none ${theme === 'dark' ? 'text-slate-200' : 'text-slate-700'}`} onClick={() => toggleAccordion('stories')}>📱 Stories, Status, Reels</span>
                                      </div>
                                      <div className="cursor-pointer px-2" onClick={() => toggleAccordion('stories')}>
                                        <span className="text-slate-500 font-black text-[10px]">{expandedPlacements.stories ? '▲' : '▼'}</span>
                                      </div>
                                    </div>
                                    {expandedPlacements.stories && (
                                      <div className={`px-10 pb-4 pt-2 flex flex-col gap-3.5 text-[13px] font-medium ${theme === 'dark' ? 'bg-[#0B0F17] text-slate-400' : 'bg-slate-50/50 text-slate-600'}`}>
                                        <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.ig_stories} onChange={()=>handleDetailedPlacementChange('ig_stories')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Instagram Stories</label>
                                        <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.fb_stories} onChange={()=>handleDetailedPlacementChange('fb_stories')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Facebook Stories</label>
                                        <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.msg_stories} onChange={()=>handleDetailedPlacementChange('msg_stories')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Messenger Stories</label>
                                        <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.ig_reels} onChange={()=>handleDetailedPlacementChange('ig_reels')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Instagram Reels</label>
                                        <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.fb_reels} onChange={()=>handleDetailedPlacementChange('fb_reels')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Facebook Reels</label>
                                        <label className="flex items-center gap-3 cursor-not-allowed opacity-50"><input type="checkbox" disabled checked={detailedPlacements.wa_status} className="w-4 h-4 rounded border-slate-500 bg-slate-500/20" /> WhatsApp Status</label>
                                      </div>
                                    )}
                                </div>

                                {/* In-stream ads for reels */}
                                <div>
                                    <div className={`p-3.5 flex justify-between items-center transition-colors ${theme === 'dark' ? 'hover:bg-[#1C2128]' : 'hover:bg-slate-50'}`}>
                                      <div className="flex items-center gap-3">
                                        <input type="checkbox" checked={isGroupChecked('instream')} onChange={(e) => handleGroupToggle('instream', e.target.checked)} className="w-4 h-4 text-blue-600 rounded border-slate-500 cursor-pointer" />
                                        <span className={`font-semibold cursor-pointer select-none ${theme === 'dark' ? 'text-slate-200' : 'text-slate-700'}`} onClick={() => toggleAccordion('instream')}>▷ In-stream ads for reels</span>
                                      </div>
                                      <div className="cursor-pointer px-2" onClick={() => toggleAccordion('instream')}>
                                        <span className="text-slate-500 font-black text-[10px]">{expandedPlacements.instream ? '▲' : '▼'}</span>
                                      </div>
                                    </div>
                                    {expandedPlacements.instream && (
                                      <div className={`px-10 pb-4 pt-2 flex flex-col gap-3.5 text-[13px] font-medium ${theme === 'dark' ? 'bg-[#0B0F17] text-slate-400' : 'bg-slate-50/50 text-slate-600'}`}>
                                        <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.instream_reels} onChange={()=>handleDetailedPlacementChange('instream_reels')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> In-stream for Reels</label>
                                        <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.fb_reels_ads} onChange={()=>handleDetailedPlacementChange('fb_reels_ads')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Ads on Facebook Reels</label>
                                      </div>
                                    )}
                                </div>

                                {/* Search results */}
                                <div>
                                    <div className={`p-3.5 flex justify-between items-center transition-colors ${theme === 'dark' ? 'hover:bg-[#1C2128]' : 'hover:bg-slate-50'}`}>
                                      <div className="flex items-center gap-3">
                                        <input type="checkbox" checked={isGroupChecked('search')} onChange={(e) => handleGroupToggle('search', e.target.checked)} className="w-4 h-4 text-blue-600 rounded border-slate-500 cursor-pointer" />
                                        <span className={`font-semibold cursor-pointer select-none ${theme === 'dark' ? 'text-slate-200' : 'text-slate-700'}`} onClick={() => toggleAccordion('search')}>🔍 Search results</span>
                                      </div>
                                      <div className="cursor-pointer px-2" onClick={() => toggleAccordion('search')}>
                                        <span className="text-slate-500 font-black text-[10px]">{expandedPlacements.search ? '▲' : '▼'}</span>
                                      </div>
                                    </div>
                                    {expandedPlacements.search && (
                                      <div className={`px-10 pb-4 pt-2 flex flex-col gap-3.5 text-[13px] font-medium ${theme === 'dark' ? 'bg-[#0B0F17] text-slate-400' : 'bg-slate-50/50 text-slate-600'}`}>
                                        <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.fb_search} onChange={()=>handleDetailedPlacementChange('fb_search')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Facebook search results</label>
                                        <label className="flex items-center gap-3 cursor-pointer opacity-50"><input type="checkbox" disabled checked={detailedPlacements.ig_search} className="w-4 h-4 rounded border-slate-500 bg-slate-500/20" /> Instagram search results</label>
                                      </div>
                                    )}
                                </div>

                                {/* Apps and sites */}
                                <div>
                                    <div className={`p-3.5 flex justify-between items-center transition-colors ${theme === 'dark' ? 'hover:bg-[#1C2128]' : 'hover:bg-slate-50'}`}>
                                      <div className="flex items-center gap-3">
                                        <input type="checkbox" checked={isGroupChecked('apps')} onChange={(e) => handleGroupToggle('apps', e.target.checked)} className="w-4 h-4 text-blue-600 rounded border-slate-500 cursor-pointer" />
                                        <span className={`font-semibold cursor-pointer select-none ${theme === 'dark' ? 'text-slate-200' : 'text-slate-700'}`} onClick={() => toggleAccordion('apps')}>💻 Apps and sites</span>
                                      </div>
                                      <div className="cursor-pointer px-2" onClick={() => toggleAccordion('apps')}>
                                        <span className="text-slate-500 font-black text-[10px]">{expandedPlacements.apps ? '▲' : '▼'}</span>
                                      </div>
                                    </div>
                                    {expandedPlacements.apps && (
                                      <div className={`px-10 pb-4 pt-2 flex flex-col gap-3.5 text-[13px] font-medium ${theme === 'dark' ? 'bg-[#0B0F17] text-slate-400' : 'bg-slate-50/50 text-slate-600'}`}>
                                        <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.an_native} onChange={()=>handleDetailedPlacementChange('an_native')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Audience Network native, banner and interstitial</label>
                                        <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.an_rewarded} onChange={()=>handleDetailedPlacementChange('an_rewarded')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Audience Network rewarded videos</label>
                                      </div>
                                    )}
                                </div>

                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>

              </div>

              {/* --- {lang === 'kh' ? '៣. ការរៀបចំការផ្សាយ' : '3. Ad Setup & Conversations'} Card (រួមបញ្ចូលគ្នា) --- */}
              <div className={`p-6 rounded-2xl shadow-sm border flex flex-col gap-5 w-full min-w-0 transition-colors ${theme === 'dark' ? 'bg-[#0D1117] border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-800'}`}>
                <h3 className={`font-bold border-b pb-3 flex items-center gap-2 text-[15px] ${theme === 'dark' ? 'border-slate-700 text-white' : 'border-slate-200 text-slate-800'}`}>
                  <span className={`p-1.5 rounded-xl ${theme === 'dark' ? 'bg-[#1C2128]' : 'bg-slate-100'}`}>🖼️</span> {lang === 'kh' ? '៣. ការរៀបចំការផ្សាយ' : '3. Ad Setup & Conversations'}
                </h3>

                <div>
                  <label className={`block text-sm font-semibold mb-1.5 ${theme === 'dark' ? 'text-slate-300' : 'text-slate-600'}`}>{lang === 'kh' ? 'ឈ្មោះការផ្សាយ' : 'Ad Name'}</label>
                  <input 
                    type="text" 
                    value={adName} 
                    onChange={(e) => saveParam("adName", e.target.value, setAdName)} 
                    className={`w-full border rounded-xl p-3 outline-none focus:border-blue-500 font-semibold ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'}`} 
                    placeholder="New Engagement Ad" 
                  />
                </div>

                {/* 🌟 Custom Dropdown ទំនើបបង្ហាញទាំង Logo Page និងឈ្មោះ */}
                <div className="relative">
                  <div 
                    onClick={() => setIsPageMenuOpen(!isPageMenuOpen)}
                    className={`p-3 flex justify-between items-center cursor-pointer border rounded-xl transition ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900'}`}
                  >
                    <div className="flex items-center gap-3 flex-1 min-w-0 pr-2">
                      {/* ឆែករកមើល Logo ពី pages ឬ facebookPages */}
                      {(() => {
                        const currentSelectedPage = pages.find(p => p.id === selectedPage) || facebookPages.find(p => p.id === selectedPage);
                        return currentSelectedPage?.picture?.data?.url ? (
                          <img loading="lazy" decoding="async" src={currentSelectedPage.picture.data.url} className="w-7 h-7 rounded-full object-cover shrink-0 border" alt="Page Logo" />
                        ) : (
                          <div className="w-7 h-7 bg-blue-600 text-white rounded-full flex items-center justify-center text-xs font-bold shrink-0">f</div>
                        );
                      })()}
                      
                      <span className="font-bold text-sm truncate block flex-1 min-w-0">
                        {selectedPage ? (pages.find(p => p.id === selectedPage)?.name || facebookPages.find(p => p.id === selectedPage)?.name || "Selected Page") : "Select a Page..."}
                      </span>
                    </div>
                    <span className="text-xs text-blue-500 shrink-0 font-bold">▼</span>
                  </div>

                  {/* Menu List ធ្លាក់ចុះ */}
                  {isPageMenuOpen && (
                    <>
                      <div className="fixed inset-0 z-40" onClick={() => setIsPageMenuOpen(false)}></div>
                      <div className={`absolute top-[110%] left-0 w-full border rounded-xl shadow-2xl z-50 max-h-60 overflow-y-auto p-1.5 flex flex-col gap-1 ${theme === 'dark' ? 'bg-[#0D1117] border-slate-700 text-white' : 'bg-white border-slate-300'}`}>
                        {pages && pages.length > 0 ? (
                          pages.map((page: any) => (
                            <div 
                              key={page.id} 
                              onClick={() => {
                                setSelectedPage(page.id);
                                localStorage.setItem("selectedPage", page.id);
                                setFbPageName(page.name);
                                localStorage.setItem("fbPageName", page.name);
                                setIsPageMenuOpen(false);
                              }}
                              className={`p-2.5 rounded-lg flex items-center gap-3 cursor-pointer transition ${selectedPage === page.id ? 'bg-blue-600 text-white font-bold' : (theme === 'dark' ? 'hover:bg-[#1C2128]' : 'hover:bg-slate-100')}`}
                            >
                              {page.picture?.data?.url ? (
                                <img loading="lazy" decoding="async" src={page.picture.data.url} className="w-7 h-7 rounded-full object-cover shrink-0 border border-slate-200" alt="Page Logo" />
                              ) : (
                                <div className="w-7 h-7 bg-[#1877F2] text-white rounded-full flex items-center justify-center text-xs font-bold shrink-0">f</div>
                              )}
                              <span className="text-sm truncate">{page.name}</span>
                            </div>
                          ))
                        ) : facebookPages && facebookPages.length > 0 ? (
                          facebookPages.map((page: any) => (
                            <div 
                              key={page.id} 
                              onClick={() => {
                                setSelectedPage(page.id);
                                localStorage.setItem("selectedPage", page.id);
                                setFbPageName(page.name);
                                localStorage.setItem("fbPageName", page.name);
                                setIsPageMenuOpen(false);
                              }}
                              className={`p-2.5 rounded-lg flex items-center gap-3 cursor-pointer transition ${selectedPage === page.id ? 'bg-blue-600 text-white font-bold' : (theme === 'dark' ? 'hover:bg-[#1C2128]' : 'hover:bg-slate-100')}`}
                            >
                              {page.picture?.data?.url ? (
                                <img loading="lazy" decoding="async" src={page.picture.data.url} className="w-8 h-8 rounded-full object-cover shrink-0 border" alt="Logo" />
                              ) : (
                                <div className="w-8 h-8 bg-blue-600 text-white rounded-full flex items-center justify-center text-xs font-bold shrink-0">f</div>
                              )}
                              <span className="text-sm truncate">{page.name}</span>
                            </div>
                          ))
                        ) : (
                          <div className="p-3 text-xs text-slate-400 text-center">គ្មាន Page ត្រូវបង្ហាញទេ (សូម Connect Facebook)</div>
                        )}
                      </div>
                    </>
                  )}
                </div>

                <div>
                  <label className={`block text-sm font-semibold mb-1.5 ${theme === 'dark' ? 'text-slate-300' : 'text-slate-600'}`}>Ad creative</label>
                  <div className={`border rounded-xl overflow-visible shadow-sm relative ${theme === 'dark' ? 'border-slate-700 bg-[#0B0F17]' : 'border-slate-200 bg-white'}`}>
                    <div className="p-4 sm:p-5">
                      {/* 🌟 Cyber Bento Live Post Preview Box */}
                      <div className={`w-full border rounded-2xl p-4 flex flex-col sm:flex-row items-start gap-4 mb-4 shadow-md relative overflow-hidden transition-all ${
                        theme === 'dark' ? 'bg-[#0B0F17] border-purple-500/30' : 'bg-slate-50 border-purple-200'
                      }`}>
                        <div className="flex items-start gap-4 flex-1 min-w-0 w-full">
                          {fetchingPosts ? (
                            <div className="p-6 text-center w-full text-slate-400 font-medium flex items-center justify-center gap-2">
                              <div className="w-4 h-4 border-2 border-purple-500/40 border-t-purple-500 rounded-full animate-spin"></div>
                              <span>⏳ កំពុងទាញយកទិន្នន័យ Post ពី Facebook...</span>
                            </div>
                          ) : (
                            <>
                              {selectedPostData?.full_picture ? (
                                <div className="relative shrink-0 group">
                                  <img loading="lazy" decoding="async" src={selectedPostData.full_picture} className="w-20 h-20 sm:w-24 sm:h-24 object-cover rounded-2xl border border-purple-500/30 shadow-md group-hover:scale-105 transition-transform" alt="Live Post" />
                                  <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded-md bg-black/70 backdrop-blur-xs text-[9px] font-mono text-purple-300">Live</span>
                                </div>
                              ) : (
                                <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl shrink-0 flex flex-col items-center justify-center text-xs border border-dashed border-slate-700 bg-slate-900/50 text-slate-400 font-bold">
                                  <span>🖼️</span>
                                  <span className="text-[10px] mt-1">No Image</span>
                                </div>
                              )}
                              <div className="flex flex-col min-w-0 flex-1 justify-between">
                                <div>
                                  <div className="flex items-center gap-2 mb-1.5">
                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-500/15 text-purple-400 border border-purple-500/30">
                                      ✨ Live Post Preview
                                    </span>
                                    {selectedPostData?.id && (
                                      <span className="text-[10px] font-mono text-slate-400 truncate">
                                        ID: #{String(selectedPostData.id).slice(-8)}
                                      </span>
                                    )}
                                  </div>
                                  <p className={`font-semibold text-xs sm:text-[13px] line-clamp-3 leading-relaxed ${theme === 'dark' ? 'text-slate-200' : 'text-slate-800'}`}>
                                    {selectedPostData?.message || (duplicatePostId || selectedPost ? `Post ID: ${duplicatePostId || selectedPost}` : "🌟 សូមចុច Select post ដើម្បីជ្រើសរើសប៉ុស្តិ៍ដែលត្រូវ Duplicate...")}
                                  </p>
                                </div>
                              </div>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 mb-2">
                        <button type="button" onClick={() => { setPostSelectionContext('create'); setIsPostMenuOpen(true); }} className="btn-shimmer flex-1 border rounded-xl py-2.5 px-4 text-xs sm:text-sm font-black flex items-center justify-center gap-2 shadow-md bg-gradient-to-r from-purple-600 to-indigo-600 text-white cursor-pointer hover:scale-[1.01] transition-all">
                          <span>📄</span> <span>ជ្រើសរើស Post ថ្មី (Select Post)</span>
                        </button>
                        <button type="button" onClick={() => setIsCreatePostOpen(true)} className={`flex-1 border rounded-xl py-2.5 px-4 text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-xs transition cursor-pointer ${theme === 'dark' ? 'bg-[#1C2128] border-slate-700 text-slate-200 hover:bg-slate-800' : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'}`}>
                          <span>+</span> <span>Create Post ថ្មី</span>
                        </button>
                      </div>
                      <span onClick={() => setIsEnterPostIdModalOpen(true)} className="text-purple-400 text-xs font-bold cursor-pointer hover:underline inline-block mt-1">
                        + Enter Custom Post ID
                      </span>
                    </div>
                  </div>
                </div>

                {/* Call to Action */}
                <div>
                  <label className={`block text-[13px] font-bold mb-1.5 flex items-center gap-1 ${theme === 'dark' ? 'text-white' : 'text-slate-800'}`}>Call to action</label>
                  <select value={normalizeCallToAction(callToAction)} onChange={(e) => saveParam("callToAction", e.target.value, setCallToAction)} className={`w-full border rounded-xl p-3 text-[14px] font-medium outline-none focus:border-[#1877F2] focus:ring-1 focus:ring-[#1877F2] shadow-sm cursor-pointer ${theme === 'dark' ? 'bg-[#0D1117] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-800'}`}>
                    <option value="SEND_MESSAGE">Send message</option>
                    <option value="LEARN_MORE">Learn more</option>
                    <option value="SHOP_NOW">Shop now</option>
                    <option value="NO_BUTTON">No button</option>
                  </select>
                </div>

                {/* ============================================== */}
                {/* 🌟 ផ្នែក Conversation (ស្ថិតក្នុងទម្រង់ Dropdown ទំនើប) */}
                {/* ============================================== */}
                <div className={`rounded-2xl border shadow-sm overflow-hidden mb-6 transition-colors ${theme === 'dark' ? 'bg-[#0D1117] border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-800'}`}>
                  
                  {/* Header សម្រាប់ចុចបើក/បិទ */}
                  <div 
                    onClick={() => setShowConversationSection(!showConversationSection)}
                    className={`p-4 flex justify-between items-center cursor-pointer select-none transition-colors ${theme === 'dark' ? 'bg-[#1C2128] hover:bg-[#4E4F50]' : 'bg-slate-100 hover:bg-slate-200'}`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="text-xl">💬</span>
                      <div>
                        <h3 className="font-bold text-[14px]">Conversations</h3>
                        <p className="text-xs text-slate-400">Create the messaging experience people see after they tap on your ad.</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-blue-600">
                        {showConversationSection ? "▲ លាក់ការកំណត់" : "▼ បើកទម្លាក់មើល"}
                      </span>
                    </div>
                  </div>

                  {/* មាតិកាខាងក្នុង (លាក់/បង្ហាញ អាស្រ័យលើ State) */}
                  {showConversationSection && (
                    <div className="p-5 border-t border-slate-200 dark:border-slate-700 animate-in fade-in duration-200 space-y-4">
                      
                      <div className="flex gap-2 mb-4 flex-wrap">
                        <button type="button" onClick={() => setTemplateTab("suggested")} className={`px-4 py-2 rounded-xl text-[13px] font-bold transition cursor-pointer ${templateTab === "suggested" ? (theme === 'dark' ? 'bg-blue-900/50 text-blue-400' : 'bg-blue-50 text-[#1877F2]') : (theme === 'dark' ? 'text-slate-400 hover:bg-[#1C2128]' : 'text-slate-600 hover:bg-slate-100')}`}>
                          {lang === 'kh' ? 'គំរូណែនាំ (Suggested)' : 'Suggested template'}
                        </button>
                        <button type="button" onClick={() => setTemplateTab("saved")} className={`px-4 py-2 rounded-xl text-[13px] font-bold transition cursor-pointer flex items-center gap-1.5 ${templateTab === "saved" ? (theme === 'dark' ? 'bg-blue-900/50 text-blue-400' : 'bg-blue-50 text-[#1877F2]') : (theme === 'dark' ? 'text-slate-400 hover:bg-[#1C2128]' : 'text-slate-600 hover:bg-slate-100')}`}>
                          <span>{lang === 'kh' ? 'គំរូបានរក្សាទុក (Saved)' : 'Saved templates'}</span>
                          <span className={`px-1.5 py-0.5 rounded-full text-[11px] font-bold ${templateTab === 'saved' ? 'bg-[#1877F2] text-white' : (theme === 'dark' ? 'bg-slate-700 text-slate-300' : 'bg-slate-200 text-slate-600')}`}>
                            {savedMsgTemplates.length}
                          </span>
                        </button>
                      </div>

                      {templateTab === "suggested" ? (
                        <div className={`border rounded-xl p-5 mb-4 shadow-sm min-w-0 ${theme === 'dark' ? 'bg-[#0B0F17] border-slate-700' : 'bg-slate-50 border-slate-200'}`}>
                          <div className={`font-bold text-sm mb-1.5 ${theme === 'dark' ? 'text-slate-200' : 'text-slate-800'}`}>Greeting</div>
                          <div className={`text-[13px] mb-4 break-words whitespace-normal ${theme === 'dark' ? 'text-slate-400' : 'text-slate-700'}`}>{msgGreeting}</div>

                          <div className={`font-bold text-sm mb-1.5 ${theme === 'dark' ? 'text-slate-200' : 'text-slate-800'}`}>Questions and responses</div>
                          <div className={`text-[13px] flex flex-col gap-1.5 mb-2 break-words whitespace-normal ${theme === 'dark' ? 'text-slate-400' : 'text-slate-700'}`}>
                            {msgQuestions.filter(q => q.q.trim() !== "").map((item, idx) => (
                              <div key={idx}>{idx + 1}. {item.q}</div>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <div className={`border rounded-xl p-4 mb-4 shadow-sm min-w-0 space-y-2.5 ${theme === 'dark' ? 'bg-[#0B0F17] border-slate-700' : 'bg-slate-50 border-slate-200'}`}>
                          {savedMsgTemplates.length === 0 ? (
                            <div className={`text-center py-6 text-[13px] ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>
                              {lang === 'kh'
                                ? 'មិនទាន់មានគំរូរក្សាទុកទេ — ចុច "+ Create template" ដើម្បីបង្កើតថ្មី។'
                                : 'No saved templates yet — click "+ Create template" to create one.'}
                            </div>
                          ) : (
                            savedMsgTemplates.map((tpl) => (
                              <div
                                key={tpl.id}
                                className={`p-3 rounded-xl border flex flex-col gap-2 ${
                                  editingTemplateId === tpl.id
                                    ? (theme === 'dark' ? 'border-blue-500 bg-blue-950/20' : 'border-[#1877F2] bg-blue-50/60')
                                    : (theme === 'dark' ? 'border-slate-700 bg-[#1C2128]' : 'border-slate-200 bg-white')
                                }`}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <div className={`font-bold text-[13px] truncate ${theme === 'dark' ? 'text-white' : 'text-slate-800'}`}>
                                      {tpl.name}
                                      {tpl.creativeId && (
                                        <span className="ml-2 text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                                          FB Synced
                                        </span>
                                      )}
                                    </div>
                                    <div className={`text-[12px] truncate ${theme === 'dark' ? 'text-slate-400' : 'text-slate-600'}`}>
                                      {tpl.greeting}
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => handleApplySavedTemplate(tpl)}
                                      className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-[#1877F2] hover:bg-[#166FE5] text-white cursor-pointer transition"
                                    >
                                      {lang === 'kh' ? 'ប្រើ' : 'Use'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        handleApplySavedTemplate(tpl);
                                        setIsEditingConversations(true);
                                      }}
                                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer transition border ${theme === 'dark' ? 'border-slate-600 text-slate-200 hover:bg-slate-700' : 'border-slate-300 text-slate-700 hover:bg-slate-100'}`}
                                    >
                                      ✎
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteSavedTemplate(tpl.id)}
                                      className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-rose-50 hover:bg-rose-100 text-rose-600 dark:bg-rose-950/40 dark:hover:bg-rose-900/50 dark:text-rose-300 cursor-pointer transition"
                                    >
                                      🗑
                                    </button>
                                  </div>
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                      )}

                      <div className="flex gap-3 flex-wrap">
                        <button type="button" onClick={() => setIsEditingConversations(true)} className={`border rounded-xl px-5 py-2.5 text-sm font-semibold shadow-sm flex items-center gap-2 transition cursor-pointer ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-slate-200 hover:bg-[#4E4F50]' : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'}`}>
                          <span>✎</span> {lang === 'kh' ? 'កែប្រែ (Edit)' : 'Edit'}
                        </button>
                        <button type="button" onClick={handleOpenCreateTemplate} className={`border rounded-xl px-5 py-2.5 text-sm font-semibold shadow-sm flex items-center gap-2 transition cursor-pointer ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-slate-200 hover:bg-[#4E4F50]' : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'}`}>
                          <span>+</span> {lang === 'kh' ? 'បង្កើតគំរូថ្មី (Create template)' : 'Create template'}
                        </button>
                      </div>

                    </div>
                  )}

                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="flex justify-end items-center gap-3 pt-3.5 border-t dark:border-slate-800 shrink-0">
              <button 
                type="button" 
                onClick={() => setIsAdDuplicateModalOpen(false)} 
                className={`px-5 py-2.5 rounded-2xl text-xs font-bold border transition-all cursor-pointer ${
                  theme === 'dark' ? 'bg-[#1C2128] border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white' : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                }`}
              >
                បោះបង់ (Cancel)
              </button>

              {/* 🌟 ប៊ូតុង OK ថ្មី Shimmer Gradient (ស្វាយ-ខៀវ) */}
              <button 
                type="button" 
                disabled={isExecutingAdDuplicate}
                onClick={executeAdvancedCampaignDuplicate} 
                className="btn-shimmer bg-gradient-to-r from-purple-600 via-indigo-600 to-blue-600 hover:from-purple-500 hover:to-blue-500 text-white font-black px-7 py-3 rounded-2xl text-xs sm:text-sm shadow-lg shadow-purple-600/30 hover:shadow-purple-600/50 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer flex items-center gap-2 disabled:opacity-50"
              >
                {isExecutingAdDuplicate ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                    <span>កំពុង Duplicate Campaign...</span>
                  </>
                ) : (
                  <>
                    <span>🚀</span>
                    <span>យល់ព្រម Duplicate (Clone Campaign 100%)</span>
                  </>
                )}
              </button>
            </div>

          </div>
        </div>
      )}
      
      {/* 🌟 Modal សម្រាប់ Duplicate Ads ក្នុង Tab Ads (Cyber Bento Modal ជាមួយ Live Post Preview) */}
      {isSingleAdDuplicateModalOpen && (
        <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/80 backdrop-blur-xl p-3 sm:p-4 animate-in fade-in zoom-in-95 duration-200">
          <div className={`rounded-3xl max-w-xl w-full p-5 sm:p-7 shadow-2xl border max-h-[92vh] overflow-y-auto custom-scrollbar relative ${
            theme === 'dark' ? 'bg-[#0D1117] border-purple-500/30 text-white shadow-[0_25px_70px_rgba(168,85,247,0.25)]' : 'bg-white border-purple-200 text-slate-900 shadow-[0_25px_70px_rgba(168,85,247,0.15)]'
          }`}>
            {/* Top Radiant Gradient Line */}
            <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-purple-500 via-indigo-500 to-blue-500"></div>

            {/* Header */}
            <div className="flex justify-between items-center mb-5 border-b pb-3.5 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-purple-500/15 border border-purple-500/30 text-purple-400 flex items-center justify-center text-xl shrink-0 shadow-md shadow-purple-500/10">
                  📋
                </div>
                <div>
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-purple-500/10 text-purple-400 border border-purple-500/20">
                      ⚡ Quick Ad Clone
                    </span>
                  </div>
                  <h3 className="font-black text-base sm:text-lg flex items-center gap-2 tracking-tight">
                    Duplicate Ads (ចម្លងការផ្សាយ)
                  </h3>
                </div>
              </div>
              <button 
                onClick={() => setIsSingleAdDuplicateModalOpen(false)} 
                className="w-9 h-9 rounded-2xl bg-slate-100 dark:bg-slate-800/80 hover:bg-rose-500/20 hover:text-rose-400 border border-transparent hover:border-rose-500/30 flex items-center justify-center font-bold text-slate-400 cursor-pointer transition-all"
              >
                ✕
              </button>
            </div>

            <div className="space-y-4 text-xs">
              
              {/* 1. Ad Name (ឈ្មោះការផ្សាយ) */}
              <div>
                <label className={`block font-bold mb-1.5 text-xs sm:text-[13px] ${theme === 'dark' ? 'text-slate-200' : 'text-slate-700'}`}>
                  {lang === 'kh' ? 'ឈ្មោះការផ្សាយ' : 'Ad Name'}
                </label>
                <input 
                  type="text" 
                  value={duplicateAdName} 
                  onChange={(e) => setDuplicateAdName(e.target.value)} 
                  className={`w-full p-3.5 rounded-2xl border text-xs sm:text-sm font-semibold outline-none transition ${theme === 'dark' ? 'bg-[#1C2128] border-slate-700 text-white focus:border-purple-500' : 'bg-slate-50 border-slate-300 text-slate-900 focus:border-purple-500'}`} 
                  placeholder="New Engagement Ads"
                />
              </div>

              {/* 2. Facebook Page Selection View */}
              <div>
                <label className={`block font-bold mb-1.5 text-xs sm:text-[13px] ${theme === 'dark' ? 'text-slate-200' : 'text-slate-700'}`}>
                  Facebook Page
                </label>
                <div className={`p-3 rounded-2xl border flex items-center justify-between ${theme === 'dark' ? 'bg-[#1C2128] border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-800'}`}>
                  <div className="flex items-center gap-2.5 truncate">
                    {selectedPageData?.picture?.data?.url ? (
                      <img loading="lazy" decoding="async" src={selectedPageData.picture.data.url} className="w-7 h-7 rounded-full object-cover border" alt="Page Logo" />
                    ) : (
                      <div className="w-7 h-7 bg-blue-600 text-white rounded-full flex items-center justify-center font-bold text-[11px]">f</div>
                    )}
                    <span className="font-bold text-xs sm:text-sm truncate">{selectedPageData?.name || fbPageName || "Wear Luxury Cambodia"}</span>
                  </div>
                  <span className="text-[11px] font-semibold text-emerald-400 px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20">Connected ✓</span>
                </div>
              </div>

              {/* 3. Ad Creative & Live Post Preview (Cyber Bento Live Post Preview) */}
              <div>
                <label className={`block font-bold mb-1.5 text-xs sm:text-[13px] ${theme === 'dark' ? 'text-slate-200' : 'text-slate-700'}`}>
                  Ad creative (ប្រភព Post សម្រាប់ការផ្សាយ)
                </label>
                
                <div className={`border rounded-2xl p-4 transition-all shadow-md ${theme === 'dark' ? 'bg-[#0B0F17] border-purple-500/30' : 'bg-slate-50 border-purple-200'}`}>
                  <div className="flex flex-col sm:flex-row items-start gap-4">
                    {(() => {
                      const matchedPost = posts.find(p => p.id === duplicatePostId);
                      return matchedPost?.full_picture ? (
                        <div className="relative shrink-0 group">
                          <img loading="lazy" decoding="async" src={matchedPost.full_picture} className="w-20 h-20 sm:w-24 sm:h-24 object-cover rounded-2xl border border-purple-500/30 shadow-md group-hover:scale-105 transition-transform" alt="Live Post" />
                          <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded-md bg-black/70 backdrop-blur-xs text-[9px] font-mono text-purple-300">Live</span>
                        </div>
                      ) : (
                        <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl shrink-0 flex flex-col items-center justify-center text-xs border border-dashed border-slate-700 bg-slate-900/50 text-slate-400 font-bold">
                          <span>🖼️</span>
                          <span className="text-[10px] mt-1">No Image</span>
                        </div>
                      );
                    })()}
                    
                    <div className="flex flex-col min-w-0 flex-1 justify-between">
                      <div>
                        <div className="flex items-center gap-2 mb-1.5">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-500/15 text-purple-400 border border-purple-500/30">
                            ✨ Live Post Preview
                          </span>
                          {duplicatePostId && (
                            <span className="text-[10px] font-mono text-slate-400 truncate">
                              ID: #{String(duplicatePostId).slice(-8)}
                            </span>
                          )}
                        </div>
                        <p className={`font-semibold text-xs sm:text-[13px] line-clamp-3 leading-relaxed ${theme === 'dark' ? 'text-slate-200' : 'text-slate-800'}`}>
                          {(() => {
                            const matchedPost = posts.find(p => p.id === duplicatePostId);
                            return matchedPost?.message || matchedPost?.story || (duplicatePostId ? `Post ID: ${duplicatePostId}` : "🌟 សូមជ្រើសរើស Post សម្រាប់ការផ្សាយពាណិជ្ជកម្មរបស់អ្នក...");
                          })()}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="mt-3.5 pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono text-slate-400 truncate max-w-[180px]">ID: {duplicatePostId || "គ្មាន ID"}</span>
                    <button 
                      type="button" 
                      onClick={() => {
                        if (duplicatePostId && duplicatePostId.includes('_')) {
                          const adOriginalPageId = duplicatePostId.split('_')[0];
                          if (adOriginalPageId && adOriginalPageId !== selectedPage) {
                            setSelectedPage(adOriginalPageId);
                            localStorage.setItem("selectedPage", adOriginalPageId);
                          }
                        }
                        setPostSelectionContext('duplicate');
                        setIsPostMenuOpen(true);
                      }}
                      className="btn-shimmer bg-gradient-to-r from-purple-600 to-indigo-600 text-white px-4 py-2 font-bold rounded-xl text-xs cursor-pointer shadow-md flex items-center gap-1.5 hover:scale-[1.02] transition-all"
                    >
                      <span>📄</span> <span>ជ្រើសរើស Post ថ្មី</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Safety notice */}
              <div className="p-3 rounded-2xl border text-[11.5px] leading-relaxed bg-blue-500/10 border-blue-500/20 text-blue-400 flex items-start gap-2">
                <span className="text-sm shrink-0">💡</span>
                <span><strong>ចំណាំ៖</strong> Ads ថ្មីដែលបាន Duplicate នឹងត្រូវកំណត់ Status ជា <span className="font-bold underline text-white">PAUSED</span> ស្វ័យប្រវត្តិ ដើម្បីឱ្យបងអាចត្រួតពិនិត្យជាមុនសិន មុននឹងចុច Active។</span>
              </div>
            </div>

            {/* Footer Buttons */}
            <div className="flex justify-end items-center gap-3 mt-6 pt-4 border-t dark:border-slate-800 shrink-0">
              <button 
                type="button" 
                onClick={() => setIsSingleAdDuplicateModalOpen(false)} 
                className={`px-5 py-2.5 rounded-2xl font-bold text-xs border transition-all cursor-pointer ${
                  theme === 'dark' ? 'bg-[#1C2128] border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white' : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                }`}
              >
                បោះបង់ (Cancel)
              </button>
              <button 
                type="button" 
                disabled={isExecutingAdDuplicate}
                onClick={executeAdDuplicateWithPost} 
                className="btn-shimmer bg-gradient-to-r from-purple-600 via-indigo-600 to-blue-600 hover:from-purple-500 hover:to-blue-500 text-white font-black px-7 py-3 rounded-2xl text-xs sm:text-sm shadow-lg shadow-purple-600/30 hover:shadow-purple-600/50 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer flex items-center gap-2 disabled:opacity-50"
              >
                {isExecutingAdDuplicate ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                    <span>កំពុង Duplicate Ad...</span>
                  </>
                ) : (
                  <>
                    <span>🚀</span>
                    <span>យល់ព្រម Duplicate (Clone Ad)</span>
                  </>
                )}
              </button>
            </div>

          </div>
        </div>
      )}

      




      {/* 🌟 Custom Ultra-Modern Delete Modal (ផ្ទាំង Pop-up លុបដ៏ទំនើបបែប Glassmorphic & Cyber Red) */}
      {isCustomDeleteModalOpen && itemToDeleteData && (() => {
        const targetItems = itemToDeleteData.items && itemToDeleteData.items.length > 0
          ? itemToDeleteData.items
          : [{ id: itemToDeleteData.id || '', name: itemToDeleteData.name || 'Item' }];
        const typeLabel = itemToDeleteData.typeLabel || 
          (itemToDeleteData.type?.includes('CAMPAIGN') ? 'Campaign' :
           itemToDeleteData.type?.includes('ADSET') ? 'Ad Set' : 'Ad');
        const count = targetItems.length;

        return (
          <div className="fixed inset-0 z-[999999] flex items-center justify-center bg-black/80 backdrop-blur-xl p-4 animate-in fade-in zoom-in-95 duration-200">
            <div className={`relative w-full max-w-lg rounded-3xl p-6 sm:p-8 shadow-2xl border transition-all text-center overflow-hidden ${
              theme === 'dark' 
                ? 'bg-[#0D1117] border-rose-500/30 text-white shadow-[0_20px_60px_rgba(244,63,94,0.25)]' 
                : 'bg-white border-rose-200 text-slate-900 shadow-[0_20px_60px_rgba(244,63,94,0.15)]'
            }`}>
              {/* Top Radiant Gradient Line */}
              <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-rose-500 via-red-500 to-amber-500"></div>

              {/* Futuristic Radar Pulse Glowing Delete Icon */}
              <div className="relative w-20 h-20 mx-auto mb-4 flex items-center justify-center">
                <div className="absolute inset-0 rounded-3xl bg-rose-500/20 animate-ping opacity-60"></div>
                <div className="relative z-10 w-20 h-20 rounded-3xl bg-gradient-to-br from-rose-500/20 via-red-500/10 to-transparent border border-rose-500/30 flex items-center justify-center text-3xl shadow-xl shadow-rose-500/25">
                  🗑️
                </div>
              </div>

              {/* Pill Tag */}
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-rose-500/10 text-rose-500 border border-rose-500/20 mb-3">
                <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse"></span>
                ផ្ទាំងបញ្ជាក់ការលុបទិន្នន័យ (Confirm Deletion)
              </div>

              {/* Modal Title */}
              <h3 className="text-xl sm:text-2xl font-black mb-2 tracking-tight">
                តើបងពិតជាចង់លុប {typeLabel} {count > 1 ? `ចំនួន ${count} នេះ` : ''}មែនទេ?
              </h3>

              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mb-4 leading-relaxed">
                {count === 1 ? (
                  <>ប៉ុស្តិ៍ <strong className="text-rose-500 font-bold">"{targetItems[0].name}"</strong> នេះនឹងត្រូវលុបចេញពី Facebook Ads Manager ទាំងស្រុង។</>
                ) : (
                  <>ប៉ុស្តិ៍ចំនួន <strong className="text-rose-500 font-bold">{count}</strong> ខាងក្រោមនេះនឹងត្រូវលុបចេញពី Facebook Ads Manager ទាំងស្រុង។</>
                )}
              </p>

              {/* Selected Items Bento Preview List */}
              <div className={`text-left rounded-2xl p-3 sm:p-4 mb-4 border max-h-48 overflow-y-auto space-y-2 ${
                theme === 'dark' ? 'bg-[#0B0F17]/90 border-slate-800' : 'bg-slate-50 border-slate-200'
              }`}>
                {targetItems.map((item, idx) => (
                  <div key={item.id || idx} className="flex items-center justify-between gap-2 p-2 rounded-xl bg-white/60 dark:bg-[#161B22] border border-slate-200/60 dark:border-slate-800 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-5 h-5 rounded-lg bg-rose-500/15 text-rose-500 flex items-center justify-center text-[10px] font-bold shrink-0">
                        {idx + 1}
                      </span>
                      <span className="font-semibold truncate text-slate-800 dark:text-slate-200 max-w-[220px] sm:max-w-[280px]" title={item.name}>
                        {item.name}
                      </span>
                    </div>
                    {item.id && (
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400 shrink-0">
                        ID: #{String(item.id).slice(-6)}
                      </span>
                    )}
                  </div>
                ))}
              </div>

              {/* Security Warning Notice */}
              <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-400 text-left text-[11px] leading-relaxed mb-6">
                <span className="text-base shrink-0 leading-none">⚠️</span>
                <span>
                  <strong>សម្គាល់:</strong> សកម្មភាពនេះលុបតែប៉ុស្តិ៍ដែលបានជ្រើសរើសប៉ុណ្ណោះ មិនប៉ះពាល់យុទ្ធនាការផ្សេងឡើយ។ ទិន្នន័យដែលលុបហើយមិនអាចទាញយកមកវិញបានទេ។
                </span>
              </div>

              {/* Action Buttons */}
              <div className="flex gap-3">
                <button 
                  type="button" 
                  disabled={isExecutingDelete}
                  onClick={() => {
                    setIsCustomDeleteModalOpen(false);
                    setItemToDeleteData(null);
                  }} 
                  className={`flex-1 py-3 px-4 rounded-2xl font-bold text-xs sm:text-sm border transition-all cursor-pointer ${
                    theme === 'dark' 
                      ? 'bg-[#1C2128] border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white' 
                      : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  បោះបង់ (Cancel)
                </button>

                <button 
                  type="button" 
                  disabled={isExecutingDelete}
                  onClick={handleConfirmCustomDelete}
                  className="btn-shimmer flex-1 py-3 px-4 rounded-2xl font-black text-xs sm:text-sm text-white bg-gradient-to-r from-rose-600 via-red-600 to-pink-600 hover:from-rose-500 hover:to-pink-500 transition-all shadow-lg shadow-rose-600/30 hover:shadow-rose-600/50 hover:scale-[1.02] active:scale-[0.98] cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {isExecutingDelete ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                      <span>កំពុងលុបពី Facebook...</span>
                    </>
                  ) : (
                    <>
                      <span>🗑️</span>
                      <span>យល់ព្រមលុប ({count > 1 ? `លុប ${count}` : 'Delete'})</span>
                    </>
                  )}
                </button>
              </div>

            </div>
          </div>
        );
      })()}

      {/* ========================================================= */}
      {/* 🌟 ផ្ទាំង 3-in-1 Full Edit Modal (Cyber Bento Edit Modal) */}
      {/* ========================================================= */}
      {isFullEditModalOpen && (
        <div className="fixed inset-0 z-[99990] flex items-center justify-center bg-black/80 backdrop-blur-xl p-3 sm:p-5 animate-in fade-in zoom-in-95 duration-200">
          <div className={`rounded-3xl max-w-4xl w-full p-5 sm:p-7 shadow-2xl border flex flex-col max-h-[92vh] overflow-hidden relative ${
            theme === 'dark' ? 'bg-[#0D1117] border-blue-500/30 text-white shadow-[0_25px_70px_rgba(59,130,246,0.25)]' : 'bg-white border-blue-200 text-slate-900 shadow-[0_25px_70px_rgba(59,130,246,0.15)]'
          }`}>
            {/* Top Radiant Gradient Line */}
            <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-blue-500 via-indigo-500 to-purple-500"></div>

            {/* Modal Header */}
            <div className="flex justify-between items-center mb-4 border-b pb-3.5 dark:border-slate-800 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-blue-500/15 border border-blue-500/30 text-blue-400 flex items-center justify-center text-xl shrink-0 shadow-md shadow-blue-500/10">
                  ✎
                </div>
                <div>
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-blue-500/10 text-blue-400 border border-blue-500/20">
                      ⚡ Smart Bento Edit
                    </span>
                  </div>
                  <h3 className="font-black text-base sm:text-lg flex items-center gap-2 tracking-tight">
                    ផ្ទៀងផ្ទាត់ និង កែសម្រួលទិន្នន័យ (Edit ទាំងមូល 100%)
                  </h3>
                  <p className="text-xs text-slate-400">ទិន្នន័យ និងការកំណត់ដើមទាំងអស់ត្រូវបានទាញយកមកដូច UI ដើម លោកអ្នកអាចកែសម្រួលបាន</p>
                </div>
              </div>
              <button 
                type="button" 
                onClick={() => setIsFullEditModalOpen(false)} 
                className="w-9 h-9 rounded-2xl bg-slate-100 dark:bg-slate-800/80 hover:bg-rose-500/20 hover:text-rose-400 border border-transparent hover:border-rose-500/30 flex items-center justify-center font-bold text-slate-400 cursor-pointer transition-all"
              >
                ✕
              </button>
            </div>

            {/* Scrollable Form Container */}
            <div className="flex-1 overflow-y-auto custom-scrollbar space-y-6 pr-2 mb-4 text-xs">
              
              {/* 1. Campaign Details */}
              <div className={`p-5 rounded-2xl border space-y-4 ${theme === 'dark' ? 'bg-[#0B0F17] border-slate-700' : 'bg-slate-50 border-slate-200'}`}>
                <div className="font-bold text-sm text-blue-600 dark:text-blue-400 flex items-center gap-1.5 border-b pb-2 dark:border-slate-800">
                  <span>📁</span> 1. Campaign Details
                </div>
                <div>
                  <label className="block text-slate-400 font-bold mb-1.5">{lang === 'kh' ? 'ឈ្មោះយុទ្ធនាការ' : 'Campaign Name'}</label>
                  <input 
                    type="text" 
                    value={campaignName}
                    onChange={(e) => saveParam("campaignName", e.target.value, setCampaignName)}
                    className={`w-full font-bold p-3 rounded-xl border outline-none text-sm ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900'}`}
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-slate-400 font-bold mb-1.5">{lang === 'kh' ? 'ទឹកលុយចំណាយ' : 'Budget Strategy'}</label>
                    <select 
                      value={budgetType} 
                      onChange={(e) => saveParam("budgetType", e.target.value, setBudgetType)} 
                      className={`w-full p-3 rounded-xl border outline-none font-semibold text-xs ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900'}`}
                    >
                      <option value="DAILY">Daily budget</option>
                      <option value="LIFETIME">Lifetime budget</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-400 font-bold mb-1.5">Budget ($)</label>
                    <input 
                      type="number" 
                      step="0.5"
                      value={budget}
                      onChange={(e) => saveParam("budget", e.target.value, setBudget)}
                      className={`w-full font-bold p-3 rounded-xl border outline-none text-sm text-emerald-500 ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900'}`}
                    />
                  </div>
                </div>
              </div>

              {/* 2. Ad Set (Targeting & Placements) - មានប្រអប់ Placements និងប្រអប់តូចៗទាំងអស់ 100% */}
              <div className={`p-5 rounded-2xl border space-y-4 ${theme === 'dark' ? 'bg-[#0B0F17] border-slate-700' : 'bg-slate-50 border-slate-200'}`}>
                <div className="font-bold text-sm text-indigo-600 dark:text-indigo-400 flex items-center gap-1.5 border-b pb-2 dark:border-slate-800">
                  <span>🎯</span> 2. Ad Set (Targeting & Placements)
                </div>
                <div>
                  <label className="block text-slate-400 font-bold mb-1.5">Ad set name</label>
                  <input 
                    type="text" 
                    value={adsetName}
                    onChange={(e) => saveParam("adsetName", e.target.value, setAdsetName)}
                    className={`w-full font-semibold p-3 rounded-xl border outline-none text-sm ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900'}`}
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-slate-400 font-bold mb-1.5">Locations</label>
                    <select value={location} onChange={(e) => saveParam("location", e.target.value, setLocation)} className={`w-full p-3 rounded-xl border outline-none font-medium text-xs cursor-pointer ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900'}`}>
                      <option value="CAMBODIA">📍 ទូទាំងប្រទេសកម្ពុជា</option>
                      <option value="PHNOM_PENH">🏙️ រាជធានីភ្នំពេញ</option>
                      <option value="SIEM_REAP">🏛️ ខេត្តសៀមរាប</option>
                      <option value="BATTAMBANG">🌾 ខេត្តបាត់ដំបង</option>
                      <option value="SIANOUKVILLE">🌊 ខេត្តព្រះសីហនុ</option>
                      <option value="KAMPOT">🌴 ខេត្តកំពត</option>
                      <option value="KAMPONG_CHAM">🌳 ខេត្តកំពង់ចាម</option>
                      <option value="KAMPONG_SPEU">⛰️ ខេត្តកំពង់ស្ពឺ</option>
                      <option value="KAMPONG_THOM">🌾 ខេត្តកំពង់ធំ</option>
                      <option value="KANDAL">🏘️ ខេត្តកណ្ដាល</option>
                      <option value="KOH_KONG">🏝️ ខេត្តកោះកុង</option>
                      <option value="KRATIE">🌿 ខេត្តក្រចេះ</option>
                      <option value="MONDUL_KIRI">🌲 ខេត្តមណ្ឌលគីរី</option>
                      <option value="PREY_VENG">🌾 ខេត្តព្រៃវែង</option>
                      <option value="PURSAT">🏞️ ខេត្តពោធិ៍សាត់</option>
                      <option value="RATANAK_KIRI">🌲 ខេត្តរតនគីរី</option>
                      <option value="STUNG_TRENG">🌊 ខេត្តស្ទឹងត្រែង</option>
                      <option value="SVAY_RIENG">🛣️ ខេត្តស្វាយរៀង</option>
                      <option value="TAKEV">🏺 ខេត្តតាកែវ</option>
                      <option value="ODOR_MEANCHEY">🌳 ខេត្តឧត្តរមានជ័យ</option>
                      <option value="KEP">🏖️ ខេត្តកែប</option>
                      <option value="PAILIN">💎 ខេត្តប៉ៃលិន</option>
                      <option value="PREAH_VIHEAR">🏛️ ខេត្តព្រះវិហារ</option>
                      <option value="TBONG_KHMUM">🌴 ខេត្តត្បូងឃ្មុំ</option>
                      <option value="BANTEAY_MEANCHEY">🌾 ខេត្តបន្ទាយមានជ័យ</option>
                      <option value="KAMPONG_CHHNANG">🏺 ខេត្តកំពង់ឆ្នាំង</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-400 font-bold mb-1.5">Gender</label>
                    <select value={gender} onChange={(e) => saveParam("gender", e.target.value, setGender)} className={`w-full p-3 rounded-xl border outline-none font-medium text-xs cursor-pointer ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900'}`}>
                      <option value="ALL">All genders</option>
                      <option value="MALE">Men</option>
                      <option value="FEMALE">Women</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-slate-400 font-bold mb-1.5">Age Range</label>
                  <div className="flex items-center gap-3">
                    <input type="number" value={ageMin} onChange={(e) => saveParam("ageMin", e.target.value, setAgeMin)} className={`w-full p-3 rounded-xl border text-center font-bold ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900'}`} />
                    <span className="text-slate-400 font-bold">ដល់</span>
                    <input type="number" value={ageMax} onChange={(e) => saveParam("ageMax", e.target.value, setAgeMax)} className={`w-full p-3 rounded-xl border text-center font-bold ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900'}`} />
                  </div>
                </div>

                {/* Detailed Targeting (Interests) */}
                <div>
                  <label className="block text-slate-400 font-bold mb-1.5">Detailed Targeting (Interests)</label>
                  <div className="flex gap-2 mb-2 flex-wrap sm:flex-nowrap">
                    <input 
                      type="text" 
                      value={interestQuery}
                      onChange={(e) => {
                        setInterestQuery(e.target.value);
                        localStorage.setItem("interestQuery", e.target.value);
                      }}
                      placeholder="Search interests (e.g. Shoes, Footwear)..."
                      className={`w-full p-2.5 rounded-xl border text-xs outline-none focus:border-blue-500 font-medium ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white placeholder-slate-400' : 'bg-white border-slate-300 text-slate-900'}`}
                    />
                    <button 
                      type="button" 
                      onClick={async () => {
                        if (!interestQuery.trim()) { alert("⚠️ សូមវាយពាក្យគន្លឹះចូលក្នុងប្រអប់ជាមុនសិន!"); return; }
                        try {
                          const res = await authFetch(`/api/interests?q=${encodeURIComponent(interestQuery)}`);
                          const result = await res.json();
                          if (result.success && result.data.length > 0) {
                            const proKeywords = result.data.map((item: any) => item.name).join(", ");
                            setTargeting(proKeywords);
                            localStorage.setItem("targeting", proKeywords);
                            alert(`🔥 ទាញយក AI Pro - Fill ចំនួន ${result.data.length} ដោយជោគជ័យ!`);
                          } else { alert("⚠️ រកមិនឃើញទិន្នន័យទេ: " + (result.error || "Unknown error")); }
                        } catch (err) { console.error("Error:", err); }
                      }}
                      className="px-4 py-2 bg-emerald-600 text-white rounded-xl text-xs font-bold hover:bg-emerald-700 shrink-0 cursor-pointer shadow-xs"
                    >
                      AI Pro-Fill
                    </button>
                    <button 
                      type="button" 
                      onClick={() => { setTargeting(""); localStorage.removeItem("targeting"); }}
                      className="px-4 py-2 bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold shrink-0 cursor-pointer hover:bg-slate-300 dark:hover:bg-slate-600"
                    >
                      Clear
                    </button>
                  </div>
                  <textarea 
                    rows={3}
                    value={targeting}
                    onChange={(e) => { setTargeting(e.target.value); localStorage.setItem("targeting", e.target.value); }}
                    className={`w-full p-3 rounded-xl border outline-none font-medium text-xs resize-y shadow-inner focus:border-blue-500 ${theme === 'dark' ? 'bg-[#0B0F17] border-slate-700 text-slate-200 placeholder-slate-500' : 'bg-slate-50 border-slate-300 text-slate-700'}`}
                  />
                </div>

                {/* 🌟 ផ្នែក Placements និងប្រអប់តូចៗទាំងអស់ 100% */}
                <div className={`border rounded-xl overflow-visible mt-2 flex-1 ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>
                  <div className={`p-3.5 border-b flex flex-wrap justify-between items-center select-none transition-colors gap-3 ${theme === 'dark' ? 'bg-[#1C2128] border-slate-700 text-white' : 'bg-slate-100 border-slate-200 text-slate-800'}`}>
                    <div onClick={() => setShowPlacementsSection(!showPlacementsSection)} className="flex items-center gap-2 cursor-pointer">
                      <label className="block text-[14px] font-extrabold cursor-pointer tracking-wide">
                        📍 Placements
                      </label>
                    </div>
                    <div className="flex items-center gap-3">
                      <button 
                        type="button"
                        onClick={(e) => { e.stopPropagation(); setPresetModalOpen('photo'); }}
                        className="px-5 py-2 min-w-[120px] justify-center rounded-xl text-[13px] font-bold text-white bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 transition-all shadow-md shadow-emerald-500/20 flex items-center gap-2 cursor-pointer transform hover:scale-[1.03] active:scale-95"
                      >
                        <span className="text-[15px] leading-none drop-shadow-sm">🖼️</span> 
                        <span className="tracking-wide">រូបភាព</span>
                      </button>

                      <button 
                        type="button"
                        onClick={(e) => { e.stopPropagation(); setPresetModalOpen('video'); }}
                        className="px-5 py-2 min-w-[120px] justify-center rounded-xl text-[13px] font-bold text-white bg-gradient-to-r from-purple-500 to-indigo-500 hover:from-purple-600 hover:to-indigo-600 transition-all shadow-md shadow-purple-500/20 flex items-center gap-2 cursor-pointer transform hover:scale-[1.03] active:scale-95"
                      >
                        <span className="text-[15px] leading-none drop-shadow-sm">🎬</span> 
                        <span className="tracking-wide">វីដេអូ</span>
                      </button>

                      <button 
                        type="button" 
                        onClick={() => setShowPlacementsSection(!showPlacementsSection)}
                        className="text-xs font-bold text-blue-600 hover:text-blue-700 hover:underline flex items-center gap-1 cursor-pointer ml-1 transition-colors"
                      >
                        {showPlacementsSection ? "▲ លាក់" : "⚙️ បើកមើល"}
                      </button>
                    </div>
                  </div>

                  {showPlacementsSection && (
                    <div className={`p-4 flex flex-col gap-4 animate-in slide-in-from-top-2 duration-200 ${theme === 'dark' ? 'bg-[#0D1117]' : 'bg-white'}`}>
                      <select 
                        value={placementType} 
                        onChange={(e) => setPlacementType(e.target.value)} 
                        className={`w-full border rounded-xl p-3 outline-none font-semibold text-sm ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900'}`}
                      >
                        <option value="ADVANTAGE">✨ Advantage+ placements</option>
                        <option value="MANUAL">⚙️ Manual placements</option>
                      </select>

                      {placementType === "MANUAL" && (
                        <div className={`flex flex-col gap-4 pt-4 border-t animate-in fade-in text-sm ${theme === 'dark' ? 'border-slate-700' : 'border-slate-100'}`}>
                          
                          {/* Devices and OS */}
                          <div className={`rounded-xl border shadow-sm transition-all ${theme === 'dark' ? 'bg-[#0B0F17] border-slate-700' : 'bg-slate-50 border-slate-200'}`}>
                            <div className="flex justify-between items-center p-3.5 cursor-pointer select-none" onClick={() => setShowDevices(!showDevices)}>
                              <h4 className={`font-bold ${theme === 'dark' ? 'text-slate-200' : 'text-slate-700'}`}>Devices and operating systems</h4>
                              <span className="text-slate-500 font-black text-xs">{showDevices ? '▲' : '▼'}</span>
                            </div>
                            {showDevices && (
                              <div className="flex flex-col gap-3 px-3.5 pb-4 animate-in fade-in slide-in-from-top-2">
                                <select value={deviceType} onChange={(e) => setDeviceType(e.target.value)} className={`w-full border rounded-xl p-2.5 outline-none cursor-pointer shadow-sm ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-700'}`}>
                                  <option value="ALL">All devices (recommended)</option>
                                  <option value="MOBILE">Mobile</option>
                                  <option value="DESKTOP">Desktop</option>
                                </select>
                                <select value={osType} onChange={(e) => setOsType(e.target.value)} className={`w-full border rounded-xl p-2.5 outline-none cursor-pointer shadow-sm ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-700'}`}>
                                  <option value="ALL">All mobile devices</option>
                                  <option value="ANDROID">Android devices only</option>
                                  <option value="IOS">iOS devices only</option>
                                  <option value="FEATURE">Feature phones only</option>
                                </select>
                                <label className={`flex items-center gap-2 mt-1 cursor-pointer font-medium select-none ${theme === 'dark' ? 'text-slate-300' : 'text-slate-700'}`}>
                                  <input 
                                    type="checkbox" 
                                    checked={wifiOnly} 
                                    onChange={(e) => { setWifiOnly(e.target.checked); localStorage.setItem("wifiOnly", String(e.target.checked)); }} 
                                    className={`w-4 h-4 rounded text-blue-600 focus:ring-blue-500 cursor-pointer ${theme === 'dark' ? 'border-slate-600 bg-[#1C2128]' : 'border-slate-300'}`} 
                                  /> 
                                  Only when connected to Wi-Fi
                                </label>
                              </div>
                            )}
                          </div>

                          {/* Platforms */}
                          <div className={`border rounded-xl shadow-sm transition-all ${theme === 'dark' ? 'bg-[#0D1117] border-slate-700' : 'bg-white border-slate-200'}`}>
                            <div className={`p-3.5 font-bold flex justify-between cursor-pointer select-none ${theme === 'dark' ? 'bg-[#1C2128] text-slate-200' : 'bg-slate-50 text-slate-700'}`} onClick={() => setShowPlatforms(!showPlatforms)}>
                              Platforms <span className="text-slate-500 font-black text-xs">{showPlatforms ? '▲' : '▼'}</span>
                            </div>
                            {showPlatforms && (
                              <div className={`p-4 grid grid-cols-2 gap-y-4 gap-x-2 font-medium animate-in fade-in slide-in-from-top-2 ${theme === 'dark' ? 'text-slate-300' : 'text-slate-700'}`}>
                                <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={platforms.facebook} onChange={() => handlePlatformChange('facebook')} className="w-4 h-4 text-blue-600 rounded border-slate-500" /> Facebook</label>
                                <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={platforms.instagram} onChange={() => handlePlatformChange('instagram')} className="w-4 h-4 text-blue-600 rounded border-slate-500" /> Instagram</label>
                                <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={platforms.audienceNetwork} onChange={() => handlePlatformChange('audienceNetwork')} className="w-4 h-4 text-blue-600 rounded border-slate-500" /> Audience Network</label>
                                <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={platforms.messenger} onChange={() => handlePlatformChange('messenger')} className="w-4 h-4 text-blue-600 rounded border-slate-500" /> Messenger</label>
                                <label className="flex items-center gap-2 cursor-not-allowed opacity-40"><input type="checkbox" disabled checked={false} className="w-4 h-4 rounded border-slate-500 bg-slate-500/20" /> WhatsApp</label>
                                <label className="flex items-center gap-2 cursor-not-allowed opacity-40"><input type="checkbox" disabled checked={false} className="w-4 h-4 rounded border-slate-500 bg-slate-500/20" /> Threads</label>
                              </div>
                            )}
                          </div>

                          {/* Placement Controls (ប្រអប់តូចៗទាំងអស់) */}
                          <div className={`border rounded-xl shadow-sm mb-2 transition-all ${theme === 'dark' ? 'bg-[#0D1117] border-slate-700' : 'bg-white border-slate-200'}`}>
                            <div className={`p-3.5 font-bold flex justify-between items-center cursor-pointer select-none ${theme === 'dark' ? 'bg-[#1C2128] text-slate-200' : 'bg-slate-50 text-slate-700'}`} onClick={() => setShowPlacementCtrls(!showPlacementCtrls)}>
                              <span className="flex items-center gap-1">Placement controls <span className="w-3.5 h-3.5 rounded-full bg-slate-400 text-[9px] flex items-center justify-center font-bold text-white">i</span></span>
                              <span className="text-slate-500 font-black text-xs">{showPlacementCtrls ? '▲' : '▼'}</span>
                            </div>
                            {showPlacementCtrls && (
                              <div className={`flex flex-col divide-y animate-in fade-in slide-in-from-top-2 ${theme === 'dark' ? 'divide-slate-700' : 'divide-slate-100'}`}>
                                
                                {/* Feeds */}
                                <div>
                                  <div className={`p-3.5 flex justify-between items-center transition-colors ${theme === 'dark' ? 'hover:bg-[#1C2128]' : 'hover:bg-slate-50'}`}>
                                    <div className="flex items-center gap-3">
                                      <input type="checkbox" checked={isGroupChecked('feeds')} onChange={(e) => handleGroupToggle('feeds', e.target.checked)} className="w-4 h-4 text-blue-600 rounded border-slate-500 cursor-pointer" />
                                      <span className={`font-semibold cursor-pointer select-none ${theme === 'dark' ? 'text-slate-200' : 'text-slate-700'}`} onClick={() => toggleAccordion('feeds')}>🪟 Feeds</span>
                                    </div>
                                    <div className="cursor-pointer px-2" onClick={() => toggleAccordion('feeds')}>
                                      <span className="text-slate-500 font-black text-[10px]">{expandedPlacements.feeds ? '▲' : '▼'}</span>
                                    </div>
                                  </div>
                                  {expandedPlacements.feeds && (
                                    <div className={`px-10 pb-4 pt-2 flex flex-col gap-3.5 text-[13px] font-medium ${theme === 'dark' ? 'bg-[#0B0F17] text-slate-400' : 'bg-slate-50/50 text-slate-600'}`}>
                                      <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.fb_feed} onChange={()=>handleDetailedPlacementChange('fb_feed')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Facebook Feed</label>
                                      <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.fb_profile} onChange={()=>handleDetailedPlacementChange('fb_profile')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Facebook profile feed</label>
                                      <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.ig_feed} onChange={()=>handleDetailedPlacementChange('ig_feed')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Instagram feed</label>
                                      <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.ig_profile} onChange={()=>handleDetailedPlacementChange('ig_profile')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Instagram profile feed</label>
                                      <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.fb_marketplace} onChange={()=>handleDetailedPlacementChange('fb_marketplace')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Facebook Marketplace</label>
                                      <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.fb_right_col} onChange={()=>handleDetailedPlacementChange('fb_right_col')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Facebook right column</label>
                                      <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.ig_explore} onChange={()=>handleDetailedPlacementChange('ig_explore')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Instagram Explore home</label>
                                      <label className="flex items-center gap-3 cursor-pointer opacity-50"><input type="checkbox" disabled checked={detailedPlacements.fb_business} className="w-4 h-4 rounded border-slate-500 bg-slate-500/20" /> Facebook Business Explore</label>
                                      <label className="flex items-center gap-3 cursor-pointer opacity-50"><input type="checkbox" disabled checked={detailedPlacements.threads_feed} className="w-4 h-4 rounded border-slate-500 bg-slate-500/20" /> Threads feed</label>
                                      <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.fb_notifications} onChange={()=>handleDetailedPlacementChange('fb_notifications')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Facebook Notifications</label>
                                    </div>
                                  )}
                                </div>

                                {/* Stories, Status, Reels */}
                                <div>
                                  <div className={`p-3.5 flex justify-between items-center transition-colors ${theme === 'dark' ? 'hover:bg-[#1C2128]' : 'hover:bg-slate-50'}`}>
                                    <div className="flex items-center gap-3">
                                      <input type="checkbox" checked={isGroupChecked('stories')} onChange={(e) => handleGroupToggle('stories', e.target.checked)} className="w-4 h-4 text-blue-600 rounded border-slate-500 cursor-pointer" />
                                      <span className={`font-semibold cursor-pointer select-none ${theme === 'dark' ? 'text-slate-200' : 'text-slate-700'}`} onClick={() => toggleAccordion('stories')}>📱 Stories, Status, Reels</span>
                                    </div>
                                    <div className="cursor-pointer px-2" onClick={() => toggleAccordion('stories')}>
                                      <span className="text-slate-500 font-black text-[10px]">{expandedPlacements.stories ? '▲' : '▼'}</span>
                                    </div>
                                  </div>
                                  {expandedPlacements.stories && (
                                    <div className={`px-10 pb-4 pt-2 flex flex-col gap-3.5 text-[13px] font-medium ${theme === 'dark' ? 'bg-[#0B0F17] text-slate-400' : 'bg-slate-50/50 text-slate-600'}`}>
                                      <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.ig_stories} onChange={()=>handleDetailedPlacementChange('ig_stories')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Instagram Stories</label>
                                      <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.fb_stories} onChange={()=>handleDetailedPlacementChange('fb_stories')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Facebook Stories</label>
                                      <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.msg_stories} onChange={()=>handleDetailedPlacementChange('msg_stories')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Messenger Stories</label>
                                      <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.ig_reels} onChange={()=>handleDetailedPlacementChange('ig_reels')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Instagram Reels</label>
                                      <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.fb_reels} onChange={()=>handleDetailedPlacementChange('fb_reels')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Facebook Reels</label>
                                      <label className="flex items-center gap-3 cursor-not-allowed opacity-50"><input type="checkbox" disabled checked={detailedPlacements.wa_status} className="w-4 h-4 rounded border-slate-500 bg-slate-500/20" /> WhatsApp Status</label>
                                    </div>
                                  )}
                                </div>

                                {/* In-stream ads for reels */}
                                <div>
                                  <div className={`p-3.5 flex justify-between items-center transition-colors ${theme === 'dark' ? 'hover:bg-[#1C2128]' : 'hover:bg-slate-50'}`}>
                                    <div className="flex items-center gap-3">
                                      <input type="checkbox" checked={isGroupChecked('instream')} onChange={(e) => handleGroupToggle('instream', e.target.checked)} className="w-4 h-4 text-blue-600 rounded border-slate-500 cursor-pointer" />
                                      <span className={`font-semibold cursor-pointer select-none ${theme === 'dark' ? 'text-slate-200' : 'text-slate-700'}`} onClick={() => toggleAccordion('instream')}>▷ In-stream ads for reels</span>
                                    </div>
                                    <div className="cursor-pointer px-2" onClick={() => toggleAccordion('instream')}>
                                      <span className="text-slate-500 font-black text-[10px]">{expandedPlacements.instream ? '▲' : '▼'}</span>
                                    </div>
                                  </div>
                                  {expandedPlacements.instream && (
                                    <div className={`px-10 pb-4 pt-2 flex flex-col gap-3.5 text-[13px] font-medium ${theme === 'dark' ? 'bg-[#0B0F17] text-slate-400' : 'bg-slate-50/50 text-slate-600'}`}>
                                      <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.instream_reels} onChange={()=>handleDetailedPlacementChange('instream_reels')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> In-stream for Reels</label>
                                      <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.fb_reels_ads} onChange={()=>handleDetailedPlacementChange('fb_reels_ads')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Ads on Facebook Reels</label>
                                    </div>
                                  )}
                                </div>

                                {/* Search results */}
                                <div>
                                  <div className={`p-3.5 flex justify-between items-center transition-colors ${theme === 'dark' ? 'hover:bg-[#1C2128]' : 'hover:bg-slate-50'}`}>
                                    <div className="flex items-center gap-3">
                                      <input type="checkbox" checked={isGroupChecked('search')} onChange={(e) => handleGroupToggle('search', e.target.checked)} className="w-4 h-4 text-blue-600 rounded border-slate-500 cursor-pointer" />
                                      <span className={`font-semibold cursor-pointer select-none ${theme === 'dark' ? 'text-slate-200' : 'text-slate-700'}`} onClick={() => toggleAccordion('search')}>🔍 Search results</span>
                                    </div>
                                    <div className="cursor-pointer px-2" onClick={() => toggleAccordion('search')}>
                                      <span className="text-slate-500 font-black text-[10px]">{expandedPlacements.search ? '▲' : '▼'}</span>
                                    </div>
                                  </div>
                                  {expandedPlacements.search && (
                                    <div className={`px-10 pb-4 pt-2 flex flex-col gap-3.5 text-[13px] font-medium ${theme === 'dark' ? 'bg-[#0B0F17] text-slate-400' : 'bg-slate-50/50 text-slate-600'}`}>
                                      <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.fb_search} onChange={()=>handleDetailedPlacementChange('fb_search')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Facebook search results</label>
                                      <label className="flex items-center gap-3 cursor-pointer opacity-50"><input type="checkbox" disabled checked={detailedPlacements.ig_search} className="w-4 h-4 rounded border-slate-500 bg-slate-500/20" /> Instagram search results</label>
                                    </div>
                                  )}
                                </div>

                                {/* Apps and sites */}
                                <div>
                                  <div className={`p-3.5 flex justify-between items-center transition-colors ${theme === 'dark' ? 'hover:bg-[#1C2128]' : 'hover:bg-slate-50'}`}>
                                    <div className="flex items-center gap-3">
                                      <input type="checkbox" checked={isGroupChecked('apps')} onChange={(e) => handleGroupToggle('apps', e.target.checked)} className="w-4 h-4 text-blue-600 rounded border-slate-500 cursor-pointer" />
                                      <span className={`font-semibold cursor-pointer select-none ${theme === 'dark' ? 'text-slate-200' : 'text-slate-700'}`} onClick={() => toggleAccordion('apps')}>💻 Apps and sites</span>
                                    </div>
                                    <div className="cursor-pointer px-2" onClick={() => toggleAccordion('apps')}>
                                      <span className="text-slate-500 font-black text-[10px]">{expandedPlacements.apps ? '▲' : '▼'}</span>
                                    </div>
                                  </div>
                                  {expandedPlacements.apps && (
                                    <div className={`px-10 pb-4 pt-2 flex flex-col gap-3.5 text-[13px] font-medium ${theme === 'dark' ? 'bg-[#0B0F17] text-slate-400' : 'bg-slate-50/50 text-slate-600'}`}>
                                      <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.an_native} onChange={()=>handleDetailedPlacementChange('an_native')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Audience Network native, banner and interstitial</label>
                                      <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.an_rewarded} onChange={()=>handleDetailedPlacementChange('an_rewarded')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Audience Network rewarded videos</label>
                                    </div>
                                  )}
                                </div>

                              </div>
                            )}
                          </div>

                        </div>
                      )}
                    </div>
                  )}
                </div>

              </div>

              {/* --- {lang === 'kh' ? '៣. ការរៀបចំការផ្សាយ' : '3. Ad Setup & Conversations'} Card --- */}
              <div className={`p-6 rounded-2xl shadow-sm border flex flex-col gap-5 w-full min-w-0 transition-colors ${theme === 'dark' ? 'bg-[#0D1117] border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-800'}`}>
                <h3 className={`font-bold border-b pb-3 flex items-center gap-2 text-[15px] ${theme === 'dark' ? 'border-slate-700 text-white' : 'border-slate-200 text-slate-800'}`}>
                  <span className={`p-1.5 rounded-xl ${theme === 'dark' ? 'bg-[#1C2128]' : 'bg-slate-100'}`}>🖼️</span> {lang === 'kh' ? '៣. ការរៀបចំការផ្សាយ' : '3. Ad Setup & Conversations'}
                </h3>

                <div>
                  <label className={`block text-sm font-semibold mb-1.5 ${theme === 'dark' ? 'text-slate-300' : 'text-slate-600'}`}>{lang === 'kh' ? 'ឈ្មោះការផ្សាយ' : 'Ad Name'}</label>
                  <input 
                    type="text" 
                    value={adName} 
                    onChange={(e) => saveParam("adName", e.target.value, setAdName)} 
                    className={`w-full border rounded-xl p-3 outline-none focus:border-blue-500 font-semibold ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'}`} 
                    placeholder="New Engagement Ad" 
                  />
                </div>

                {/* Facebook Page Dropdown */}
                <div className="relative">
                  <div 
                    onClick={() => setIsPageMenuOpen(!isPageMenuOpen)}
                    className={`p-3 flex justify-between items-center cursor-pointer border rounded-xl transition ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900'}`}
                  >
                    <div className="flex items-center gap-3 flex-1 min-w-0 pr-2">
                      {(() => {
                        const currentSelectedPage = pages.find(p => p.id === selectedPage) || facebookPages.find(p => p.id === selectedPage);
                        return currentSelectedPage?.picture?.data?.url ? (
                          <img loading="lazy" decoding="async" src={currentSelectedPage.picture.data.url} className="w-7 h-7 rounded-full object-cover shrink-0 border" alt="Page Logo" />
                        ) : (
                          <div className="w-7 h-7 bg-blue-600 text-white rounded-full flex items-center justify-center text-xs font-bold shrink-0">f</div>
                        );
                      })()}
                      <span className="font-bold text-sm truncate block flex-1 min-w-0">
                        {selectedPage ? (pages.find(p => p.id === selectedPage)?.name || facebookPages.find(p => p.id === selectedPage)?.name || fbPageName || "Selected Page") : "Select a Page..."}
                      </span>
                    </div>
                    <span className="text-xs text-blue-500 shrink-0 font-bold">▼</span>
                  </div>

                  {isPageMenuOpen && (
                    <>
                      <div className="fixed inset-0 z-40" onClick={() => setIsPageMenuOpen(false)}></div>
                      <div className={`absolute top-[110%] left-0 w-full border rounded-xl shadow-2xl z-50 max-h-60 overflow-y-auto p-1.5 flex flex-col gap-1 ${theme === 'dark' ? 'bg-[#0D1117] border-slate-700 text-white' : 'bg-white border-slate-300'}`}>
                        {(pages.length > 0 ? pages : facebookPages).map((page: any) => (
                          <div 
                            key={page.id} 
                            onClick={() => {
                              setSelectedPage(page.id);
                              localStorage.setItem("selectedPage", page.id);
                              setFbPageName(page.name);
                              localStorage.setItem("fbPageName", page.name);
                              setIsPageMenuOpen(false);
                            }}
                            className={`p-2.5 rounded-lg flex items-center gap-3 cursor-pointer transition ${selectedPage === page.id ? 'bg-blue-600 text-white font-bold' : (theme === 'dark' ? 'hover:bg-[#1C2128]' : 'hover:bg-slate-100')}`}
                          >
                            {page.picture?.data?.url ? (
                              <img loading="lazy" decoding="async" src={page.picture.data.url} className="w-7 h-7 rounded-full object-cover shrink-0 border border-slate-200" alt="Page Logo" />
                            ) : (
                              <div className="w-7 h-7 bg-[#1877F2] text-white rounded-full flex items-center justify-center text-xs font-bold shrink-0">f</div>
                            )}
                            <span className="text-sm truncate">{page.name}</span>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>

                {/* Ad creative */}
                <div>
                  <label className={`block text-sm font-semibold mb-1.5 ${theme === 'dark' ? 'text-slate-300' : 'text-slate-600'}`}>Ad creative</label>
                  <div className={`border rounded-xl overflow-visible shadow-sm relative ${theme === 'dark' ? 'border-slate-700 bg-[#0B0F17]' : 'border-slate-200 bg-white'}`}>
                    <div className="p-4 sm:p-5">
                      {/* 🌟 Cyber Bento Live Post Preview Box */}
                      <div className={`w-full border rounded-2xl p-4 flex flex-col sm:flex-row items-start gap-4 mb-4 shadow-md relative overflow-hidden transition-all ${
                        theme === 'dark' ? 'bg-[#0B0F17] border-blue-500/30' : 'bg-slate-50 border-blue-200'
                      }`}>
                        <div className="flex items-start gap-4 flex-1 min-w-0 w-full">
                          {fetchingPosts ? (
                            <div className="p-6 text-center w-full text-slate-400 font-medium flex items-center justify-center gap-2">
                              <div className="w-4 h-4 border-2 border-blue-500/40 border-t-blue-500 rounded-full animate-spin"></div>
                              <span>⏳ កំពុងទាញយកទិន្នន័យ Post ពី Facebook...</span>
                            </div>
                          ) : (
                            <>
                              {selectedPostData?.full_picture ? (
                                <div className="relative shrink-0 group">
                                  <img loading="lazy" decoding="async" src={selectedPostData.full_picture} className="w-20 h-20 sm:w-24 sm:h-24 object-cover rounded-2xl border border-blue-500/30 shadow-md group-hover:scale-105 transition-transform" alt="Live Post" />
                                  <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded-md bg-black/70 backdrop-blur-xs text-[9px] font-mono text-blue-300">Live</span>
                                </div>
                              ) : (
                                <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl shrink-0 flex flex-col items-center justify-center text-xs border border-dashed border-slate-700 bg-slate-900/50 text-slate-400 font-bold">
                                  <span>🖼️</span>
                                  <span className="text-[10px] mt-1">No Image</span>
                                </div>
                              )}
                              <div className="flex flex-col min-w-0 flex-1 justify-between">
                                <div>
                                  <div className="flex items-center gap-2 mb-1.5">
                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/15 text-blue-400 border border-blue-500/30">
                                      ✨ Live Post Preview
                                    </span>
                                    {selectedPostData?.id && (
                                      <span className="text-[10px] font-mono text-slate-400 truncate">
                                        ID: #{String(selectedPostData.id).slice(-8)}
                                      </span>
                                    )}
                                  </div>
                                  <p className={`font-semibold text-xs sm:text-[13px] line-clamp-3 leading-relaxed ${theme === 'dark' ? 'text-slate-200' : 'text-slate-800'}`}>
                                    {selectedPostData?.message || (selectedPost || duplicatePostId ? `Post ID: ${selectedPost || duplicatePostId}` : "🌟 សូមចុច Select post ដើម្បីជ្រើសរើសប៉ុស្តិ៍...")}
                                  </p>
                                </div>
                              </div>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 mb-2">
                        <button type="button" onClick={() => { setPostSelectionContext('create'); setIsPostMenuOpen(true); }} className="btn-shimmer flex-1 border rounded-xl py-2.5 px-4 text-xs sm:text-sm font-black flex items-center justify-center gap-2 shadow-md bg-gradient-to-r from-blue-600 to-indigo-600 text-white cursor-pointer hover:scale-[1.01] transition-all">
                          <span>📄</span> <span>ជ្រើសរើស Post ថ្មី (Select Post)</span>
                        </button>
                        <button type="button" onClick={() => setIsCreatePostOpen(true)} className={`flex-1 border rounded-xl py-2.5 px-4 text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-xs transition cursor-pointer ${theme === 'dark' ? 'bg-[#1C2128] border-slate-700 text-slate-200 hover:bg-slate-800' : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'}`}>
                          <span>+</span> <span>Create Post ថ្មី</span>
                        </button>
                      </div>
                      <span onClick={() => setIsEnterPostIdModalOpen(true)} className="text-blue-400 text-xs font-bold cursor-pointer hover:underline inline-block mt-1">
                        + Enter Custom Post ID
                      </span>
                    </div>
                  </div>
                </div>

                {/* Call to Action */}
                <div>
                  <label className={`block text-[13px] font-bold mb-1.5 flex items-center gap-1 ${theme === 'dark' ? 'text-white' : 'text-slate-800'}`}>Call to action</label>
                  <select value={normalizeCallToAction(callToAction)} onChange={(e) => saveParam("callToAction", e.target.value, setCallToAction)} className={`w-full border rounded-xl p-3 text-[14px] font-medium outline-none focus:border-[#1877F2] focus:ring-1 focus:ring-[#1877F2] shadow-sm cursor-pointer ${theme === 'dark' ? 'bg-[#0D1117] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-800'}`}>
                    <option value="SEND_MESSAGE">Send message</option>
                    <option value="LEARN_MORE">Learn more</option>
                    <option value="SHOP_NOW">Shop now</option>
                    <option value="NO_BUTTON">No button</option>
                  </select>
                </div>

              </div>

            </div>

            {/* Footer Buttons */}
            <div className="flex justify-end items-center gap-3 mt-4 pt-3.5 border-t dark:border-slate-800 shrink-0">
              <button 
                type="button" 
                onClick={() => setIsFullEditModalOpen(false)} 
                className={`px-5 py-2.5 rounded-2xl text-xs font-bold border transition-all cursor-pointer ${
                  theme === 'dark' ? 'bg-[#1C2128] border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white' : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                }`}
              >
                បោះបង់ (Cancel)
              </button>

              <button 
                type="button" 
                disabled={isSavingFullEdit}
                onClick={handleExecuteFullEdit} 
                className="btn-shimmer bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 text-white font-black px-7 py-3 rounded-2xl text-xs sm:text-sm shadow-lg shadow-blue-600/30 hover:shadow-blue-600/50 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer flex items-center gap-2 disabled:opacity-50"
              >
                {isSavingFullEdit ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                    <span>កំពុងរក្សាទុកក្នុង Facebook...</span>
                  </>
                ) : (
                  <>
                    <span>✓</span>
                    <span>យល់ព្រមរក្សាទុក (Save Changes 100%)</span>
                  </>
                )}
              </button>
            </div>

          </div>
        </div>
      )}

      {/* 🎯 Smart Ad Rules Modal (ច្បាប់បិទ Ad ស្វ័យប្រវត្តិកុំឱ្យខាតលុយ) */}
      <SmartRulesModal
        lang={lang}
        isOpen={isSmartRulesModalOpen}
        onClose={() => setIsSmartRulesModalOpen(false)}
        theme={theme}
        selectedAdAccount={selectedAdAccount}
        showToast={showToast}
        onRulesTriggered={() => {
          if (typeof fetchAds === 'function') fetchAds();
          if (typeof fetchCampaigns === 'function') fetchCampaigns();
        }}
      />

      {/* 🧾 Digital Invoice Modal (សម្រាប់ Admin CRM) */}
      <DigitalInvoiceModal
        isOpen={isAdminInvoiceModalOpen}
        onClose={() => setIsAdminInvoiceModalOpen(false)}
        invoiceData={selectedAdminInvoice}
        theme={theme}
      />

      {/* 💰 Full-Option Revenue History Modal (សម្រាប់ Admin CRM) */}
      <RevenueHistoryModal
        isOpen={isRevenueHistoryOpen}
        onClose={() => setIsRevenueHistoryOpen(false)}
        clients={clients}
        theme={theme}
        lang={lang}
      />


      {/* 🔒 Admin Password Confirmation Modal for Quick Extend (+30 ថ្ងៃ) */}
      {quickExtendTarget && (
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          onClick={() => {
            if (!quickExtendSubmitting) {
              setQuickExtendTarget(null);
              setQuickExtendPassword('');
              setQuickExtendError('');
            }
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-md rounded-2xl border shadow-2xl p-6 ${
              theme === 'dark'
                ? 'bg-slate-900 border-slate-700 text-slate-100'
                : 'bg-white border-slate-200 text-slate-800'
            }`}
          >
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center text-xl">
                🔒
              </div>
              <div>
                <h3 className="text-base font-bold">
                  បញ្ជាក់លេខសម្ងាត់ Admin
                </h3>
                <p className="text-xs text-slate-400">
                  បន្តសុពលភាព +{quickExtendTarget.additionalDays} ថ្ងៃជូន{' '}
                  <span className="font-semibold text-emerald-500">
                    {quickExtendTarget.item?.client_name || 'អតិថិជន'}
                  </span>
                </p>
              </div>
            </div>

            <form onSubmit={handleConfirmQuickExtend} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold mb-1.5 text-slate-500 dark:text-slate-400">
                  លេខសម្ងាត់ Admin (Admin Password)
                </label>
                <input
                  type="password"
                  autoFocus
                  value={quickExtendPassword}
                  onChange={(e) => {
                    setQuickExtendPassword(e.target.value);
                    if (quickExtendError) setQuickExtendError('');
                  }}
                  placeholder="បញ្ចូលលេខសម្ងាត់ Admin..."
                  className={`w-full px-3.5 py-2.5 rounded-xl border text-sm outline-none focus:ring-2 focus:ring-emerald-500/50 ${
                    theme === 'dark'
                      ? 'bg-slate-800 border-slate-700 text-white placeholder-slate-500'
                      : 'bg-slate-50 border-slate-300 text-slate-900 placeholder-slate-400'
                  }`}
                />
                {quickExtendError && (
                  <p className="mt-2 text-xs font-semibold text-rose-500">
                    ❌ {quickExtendError}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={quickExtendSubmitting}
                  onClick={() => {
                    setQuickExtendTarget(null);
                    setQuickExtendPassword('');
                    setQuickExtendError('');
                  }}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                    theme === 'dark'
                      ? 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                  }`}
                >
                  បោះបង់
                </button>
                <button
                  type="submit"
                  disabled={quickExtendSubmitting}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white transition shadow-sm cursor-pointer flex items-center gap-1.5"
                >
                  {quickExtendSubmitting ? 'កំពុងផ្ទៀងផ្ទាត់...' : `⚡ បញ្ជាក់ +${quickExtendTarget.additionalDays} ថ្ងៃ`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 🌟 Enter Post ID Modal (Bilingual + Loading + Inline Error) */}
      {isEnterPostIdModalOpen && (
        <div
          className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-150"
          onClick={() => {
            if (!isFetchingManualPost) {
              setIsEnterPostIdModalOpen(false);
              setManualPostError("");
            }
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-md rounded-2xl border shadow-2xl p-6 ${
              theme === 'dark'
                ? 'bg-[#0D1117] border-slate-700 text-white'
                : 'bg-white border-slate-200 text-slate-900'
            }`}
          >
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <h3 className="text-base font-extrabold flex items-center gap-2">
                  <span>🆔</span>
                  <span>
                    {lang === 'kh' ? 'បញ្ចូល Post ID (Enter Post ID)' : 'Enter Post ID'}
                  </span>
                </h3>
                <p className={`text-xs mt-1 leading-relaxed ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>
                  {lang === 'kh'
                    ? 'បញ្ចូល Post ID ឬ PageID_PostID ដើម្បីទាញយក Post មកបង្ហាញ Preview។ (Enter a Post ID or PageID_PostID.)'
                    : 'Enter a Post ID or PageID_PostID from the selected Facebook Page to load it into Ad preview.'}
                </p>
              </div>
              <button
                type="button"
                disabled={isFetchingManualPost}
                onClick={() => {
                  setIsEnterPostIdModalOpen(false);
                  setManualPostError("");
                }}
                aria-label="Close"
                className={`w-8 h-8 rounded-lg flex items-center justify-center text-sm font-bold cursor-pointer transition disabled:opacity-50 ${
                  theme === 'dark' ? 'hover:bg-slate-800 text-slate-400' : 'hover:bg-slate-100 text-slate-500'
                }`}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleEnterPostIdSubmit} className="space-y-4">
              <div>
                <label className={`block text-xs font-semibold mb-1.5 ${theme === 'dark' ? 'text-slate-300' : 'text-slate-600'}`}>
                  {lang === 'kh' ? 'Post ID ឬ PageID_PostID' : 'Post ID or PageID_PostID'}
                </label>
                <input
                  type="text"
                  autoFocus
                  disabled={isFetchingManualPost}
                  value={manualPostId}
                  onChange={(e) => {
                    setManualPostId(e.target.value);
                    if (manualPostError) setManualPostError("");
                  }}
                  placeholder={selectedPage ? `e.g. ${selectedPage}_1234567890` : 'e.g. 123456789012345_987654321098765'}
                  className={`w-full px-3.5 py-2.5 rounded-xl border text-sm font-medium outline-none focus:ring-2 focus:ring-[#1877F2]/40 focus:border-[#1877F2] disabled:opacity-60 ${
                    theme === 'dark'
                      ? 'bg-[#1C2128] border-slate-600 text-white placeholder-slate-500'
                      : 'bg-slate-50 border-slate-300 text-slate-900 placeholder-slate-400'
                  }`}
                />
                {!selectedPage && (
                  <p className="mt-1.5 text-[11px] font-medium text-amber-500">
                    ⚠️ {lang === 'kh'
                      ? 'បងមិនទាន់បានជ្រើសរើស Page ទេ — សូមជ្រើស Page ឬប្រើទម្រង់ PageID_PostID។'
                      : 'No Page selected yet — select a Page or enter full PageID_PostID.'}
                  </p>
                )}
                {manualPostError && (
                  <div className={`mt-2.5 rounded-xl border px-3 py-2 text-xs font-semibold leading-snug ${
                    theme === 'dark'
                      ? 'bg-rose-950/40 border-rose-800 text-rose-300'
                      : 'bg-rose-50 border-rose-200 text-rose-700'
                  }`}>
                    ❌ {manualPostError}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={isFetchingManualPost}
                  onClick={() => {
                    setIsEnterPostIdModalOpen(false);
                    setManualPostError("");
                  }}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer disabled:opacity-50 ${
                    theme === 'dark'
                      ? 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                  }`}
                >
                  {lang === 'kh' ? 'បោះបង់ (Cancel)' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={isFetchingManualPost}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-[#1877F2] hover:bg-[#166FE5] disabled:opacity-60 text-white transition shadow-sm cursor-pointer flex items-center gap-2"
                >
                  {isFetchingManualPost ? (
                    <>
                      <span className="inline-block w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                      <span>{lang === 'kh' ? 'កំពុងទាញយក...' : 'Loading...'}</span>
                    </>
                  ) : (
                    <span>{lang === 'kh' ? 'ទាញយក Post (Load Post)' : 'Load Post'}</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 🌟 Hover Facebook Ad Preview Card for Post Thumbnails */}
      {hoveredPostThumb && (() => {
        const p = hoveredPostThumb.post;
        const subImages: string[] =
          p?.attachments?.data?.[0]?.subattachments?.data
            ?.map((item: any) => item?.media?.image?.src)
            .filter(Boolean) || [];
        const hasAlbum = subImages.length > 1;
        const extraCount = subImages.length > 4 ? subImages.length - 4 : 0;
        const pageAvatar =
          selectedPageData?.picture?.data?.url ||
          (selectedPage ? `https://graph.facebook.com/${selectedPage}/picture?type=normal` : "");
        const pageTitle = selectedPageData?.name || fbPageName || "Facebook Page";
        const likesNum = p?.likesCount ?? p?.reactions?.summary?.total_count ?? p?.likes?.summary?.total_count ?? 0;
        const commentsNum = p?.commentsCount ?? p?.comments?.summary?.total_count ?? 0;
        const sharesNum = p?.sharesCount ?? p?.shares?.count ?? 0;

        return (
          <div
            className={`fixed z-[10000000] pointer-events-none w-[340px] rounded-xl border shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150 ${
              theme === 'dark' ? 'bg-[#18191A] border-slate-700 text-white' : 'bg-white border-gray-200 text-[#050505]'
            }`}
            style={{ left: hoveredPostThumb.x, top: hoveredPostThumb.y }}
          >
            {/* Header */}
            <div className="p-3 pb-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                {pageAvatar ? (
                  <img src={pageAvatar} alt={pageTitle} className="w-9 h-9 rounded-full object-cover border border-gray-200 shrink-0" />
                ) : (
                  <div className="w-9 h-9 rounded-full bg-blue-100 text-[#1877F2] font-bold flex items-center justify-center shrink-0">
                    {pageTitle.charAt(0)}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="text-[13px] font-bold truncate">{pageTitle}</div>
                  <div className={`text-[11px] flex items-center gap-1 ${theme === 'dark' ? 'text-slate-400' : 'text-[#65676B]'}`}>
                    <span>Sponsored</span>
                    <span>·</span>
                    <span>🌐</span>
                  </div>
                </div>
              </div>
              <span className="text-slate-400 font-bold text-sm px-1">•••</span>
            </div>

            {/* Caption */}
            {(p?.message || p?.story) && (
              <div className="px-3 pb-2 text-[12.5px] leading-snug line-clamp-3 whitespace-pre-line">
                {p.message || p.story}
              </div>
            )}

            {/* Media: Album 2x2 Grid or Single Image */}
            {hasAlbum ? (
              <div className="grid grid-cols-2 gap-0.5 bg-gray-200 dark:bg-slate-800">
                {subImages.slice(0, 4).map((imgSrc, idx) => (
                  <div key={idx} className="relative aspect-square bg-black/5 overflow-hidden">
                    <img src={imgSrc} alt={`Album ${idx + 1}`} className="w-full h-full object-cover" />
                    {idx === 3 && extraCount > 0 && (
                      <div className="absolute inset-0 bg-black/55 flex items-center justify-center text-white text-xl font-extrabold">
                        +{extraCount}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : p?.full_picture ? (
              <img src={p.full_picture} alt="Post preview" className="w-full max-h-[290px] object-cover bg-black/5" />
            ) : null}

            {/* Messenger CTA Bar */}
            <div className={`px-3 py-2.5 flex items-center justify-between border-b ${theme === 'dark' ? 'bg-[#242526] border-slate-700' : 'bg-[#F0F2F5] border-gray-200'}`}>
              <div className="min-w-0">
                <div className={`text-[10px] font-semibold uppercase tracking-wide ${theme === 'dark' ? 'text-slate-400' : 'text-[#65676B]'}`}>
                  Chat in Messenger
                </div>
                <div className="text-[12.5px] font-bold truncate">Send message</div>
              </div>
              <span className={`px-3 py-1 rounded-md text-[12px] font-bold shrink-0 ${theme === 'dark' ? 'bg-slate-700 text-white' : 'bg-[#E4E6EB] text-[#050505]'}`}>
                Send
              </span>
            </div>

            {/* Footer Reactions */}
            <div className={`px-3 py-2 flex items-center justify-around text-[12px] font-semibold ${theme === 'dark' ? 'text-slate-400' : 'text-[#65676B]'}`}>
              <span>👍 Like{likesNum > 0 ? ` (${likesNum})` : ''}</span>
              <span>💬 Comment{commentsNum > 0 ? ` (${commentsNum})` : ''}</span>
              <span>↪ Share{sharesNum > 0 ? ` (${sharesNum})` : ''}</span>
            </div>
          </div>
        );
      })()}

      <RecoveryPasswordModal theme={theme} />

    </div>
  );
}
