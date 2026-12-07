use crate::hal::types::{NicInterface, NicSplitConfig, QosPriority, QosProcessRule};
use crate::hal::{HalFuture, NetworkShaper};
use tokio::sync::RwLock;

struct NetworkState {
    split: NicSplitConfig,
    rules: Vec<QosProcessRule>,
}

pub struct MockNetworkShaper {
    state: RwLock<NetworkState>,
}

impl MockNetworkShaper {
    pub fn new() -> Self {
        Self {
            state: RwLock::new(NetworkState {
                split: NicSplitConfig {
                    wfp_enabled: true,
                    split_routing_enabled: true,
                    auto_throttle_launchers: true,
                    ethernet_link_mbps: 2500,
                    wifi_link_mbps: 2400,
                },
                rules: vec![
                    QosProcessRule {
                        exe_name: "VALORANT-Win64-Shipping.exe".into(),
                        label: "Valorant (128Hz UDP)".into(),
                        protocol: "UDP".into(),
                        priority: QosPriority::CriticalGame,
                        assigned_nic: NicInterface::Ethernet,
                        max_kbps: None,
                        tx_kbps: 412,
                        rx_kbps: 865,
                    },
                    QosProcessRule {
                        exe_name: "Discord.exe".into(),
                        label: "Discord Voice".into(),
                        protocol: "UDP".into(),
                        priority: QosPriority::RealtimeVoice,
                        assigned_nic: NicInterface::Ethernet,
                        max_kbps: None,
                        tx_kbps: 96,
                        rx_kbps: 128,
                    },
                    QosProcessRule {
                        exe_name: "steam.exe".into(),
                        label: "Steam Content CDN".into(),
                        protocol: "TCP".into(),
                        priority: QosPriority::Throttled,
                        assigned_nic: NicInterface::Wifi,
                        max_kbps: Some(4096),
                        tx_kbps: 140,
                        rx_kbps: 3820,
                    },
                    QosProcessRule {
                        exe_name: "OneDrive.exe".into(),
                        label: "OneDrive Cloud Sync".into(),
                        protocol: "TCP".into(),
                        priority: QosPriority::Throttled,
                        assigned_nic: NicInterface::Wifi,
                        max_kbps: Some(512),
                        tx_kbps: 24,
                        rx_kbps: 112,
                    },
                ],
            }),
        }
    }
}

impl NetworkShaper for MockNetworkShaper {
    fn get_rules<'a>(&'a self) -> HalFuture<'a, (NicSplitConfig, Vec<QosProcessRule>)> {
        Box::pin(async move {
            let guard = self.state.read().await;
            Ok((guard.split.clone(), guard.rules.clone()))
        })
    }

    fn set_split_config<'a>(&'a self, config: NicSplitConfig) -> HalFuture<'a, NicSplitConfig> {
        Box::pin(async move {
            let mut guard = self.state.write().await;
            guard.split = config.clone();
            Ok(config)
        })
    }

    fn upsert_rule<'a>(&'a self, rule: QosProcessRule) -> HalFuture<'a, Vec<QosProcessRule>> {
        Box::pin(async move {
            let mut guard = self.state.write().await;
            if let Some(existing) = guard.rules.iter_mut().find(|r| r.exe_name == rule.exe_name) {
                *existing = rule;
            } else {
                guard.rules.push(rule);
            }
            Ok(guard.rules.clone())
        })
    }
}
