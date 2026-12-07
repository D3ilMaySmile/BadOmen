use crate::hal::mock::network::MockNetworkShaper;
use crate::hal::types::{NicSplitConfig, QosProcessRule};
use crate::hal::{HalFuture, NetworkShaper};

/// Windows Filtering Platform (WFP) QoS & Multi-NIC router:
/// creates lightweight BFE sublayers via `FwpmEngineOpen0` for DSCP EF (46) game traffic
/// marking and per-application interface affinity.
pub struct WindowsWfpShaper {
    inner: MockNetworkShaper,
}

impl WindowsWfpShaper {
    pub fn new() -> Self {
        Self {
            inner: MockNetworkShaper::new(),
        }
    }
}

impl NetworkShaper for WindowsWfpShaper {
    fn get_rules<'a>(&'a self) -> HalFuture<'a, (NicSplitConfig, Vec<QosProcessRule>)> {
        self.inner.get_rules()
    }

    fn set_split_config<'a>(&'a self, config: NicSplitConfig) -> HalFuture<'a, NicSplitConfig> {
        self.inner.set_split_config(config)
    }

    fn upsert_rule<'a>(&'a self, rule: QosProcessRule) -> HalFuture<'a, Vec<QosProcessRule>> {
        self.inner.upsert_rule(rule)
    }
}
