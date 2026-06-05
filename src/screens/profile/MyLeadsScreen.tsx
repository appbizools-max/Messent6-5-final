import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Linking,
  Dimensions,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { db, auth } from '../../services/firebase';
import { collection, query, where, onSnapshot, getDocs } from 'firebase/firestore';

const { width } = Dimensions.get('window');

export default function MyLeadsScreen({ navigation }: any) {
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(true);
  const [businessIds, setBusinessIds] = useState<string[]>([]);
  const [businesses, setBusinesses] = useState<any[]>([]);
  const [leads, setLeads] = useState<any[]>([]);

  useEffect(() => {
    const userId = auth.currentUser?.uid;
    if (!userId) {
      setLoading(false);
      return;
    }

    // 1. Fetch user's registered businesses
    const bizQuery = query(
      collection(db, 'vendors'),
      where('userId', '==', userId)
    );

    const unsubscribeBiz = onSnapshot(bizQuery, (snapshot) => {
      const bizList = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      setBusinesses(bizList);
      
      const ids = bizList.map(b => b.id);
      setBusinessIds(ids);
      
      if (ids.length === 0) {
        setLoading(false);
      }
    }, (error) => {
      console.error("Error fetching businesses for leads:", error);
      setLoading(false);
    });

    return () => unsubscribeBiz();
  }, []);

  useEffect(() => {
    if (businessIds.length === 0) {
      setLeads([]);
      return;
    }

    setLoading(true);

    // 2. Listen to leads collection for user's businesses
    // Firestore 'in' filters support up to 10 elements, which covers typical cases
    const sliceIds = businessIds.slice(0, 10);
    const leadsQuery = query(
      collection(db, 'leads'),
      where('vendorId', 'in', sliceIds)
    );

    const unsubscribeLeads = onSnapshot(leadsQuery, (snapshot) => {
      const leadsList = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));

      // Sort by date descending
      const sortedLeads = leadsList.sort((a: any, b: any) => {
        const dateA = new Date(a.createdAt || 0).getTime();
        const dateB = new Date(b.createdAt || 0).getTime();
        return dateB - dateA;
      });

      setLeads(sortedLeads);
      setLoading(false);
    }, (error) => {
      console.error("Error listening to leads:", error);
      setLoading(false);
    });

    return () => unsubscribeLeads();
  }, [businessIds]);

  const handleCall = (phone: string) => {
    if (phone) {
      Linking.openURL(`tel:${phone}`);
    }
  };

  const handleWhatsApp = (phone: string) => {
    if (phone) {
      Linking.openURL(`whatsapp://send?phone=${phone}`);
    }
  };

  const formatLeadTime = (isoString: string) => {
    if (!isoString) return 'N/A';
    try {
      const date = new Date(isoString);
      return date.toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch (e) {
      return 'Just now';
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <StatusBar style="dark" />
      
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color="#1e293b" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>My Customer Leads</Text>
        <View style={{ width: 40 }} />
      </View>

      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color="#3b5fa6" />
          <Text style={styles.loadingText}>Loading leads...</Text>
        </View>
      ) : businesses.length === 0 ? (
        <View style={styles.emptyContainer}>
          <View style={styles.emptyIconWrap}>
            <Ionicons name="business-outline" size={60} color="#cbd5e1" />
          </View>
          <Text style={styles.emptyTitle}>No Business Registered</Text>
          <Text style={styles.emptyDesc}>
            Register your business directory profile first to start receiving inquiries and leads.
          </Text>
          <TouchableOpacity
            style={styles.actionBtn}
            onPress={() => navigation.navigate('VendorRegistration')}
          >
            <Text style={styles.actionBtnText}>Register Business Now</Text>
          </TouchableOpacity>
        </View>
      ) : leads.length === 0 ? (
        <View style={styles.emptyContainer}>
          <View style={styles.emptyIconWrap}>
            <Ionicons name="people-outline" size={60} color="#cbd5e1" />
          </View>
          <Text style={styles.emptyTitle}>No Leads Yet</Text>
          <Text style={styles.emptyDesc}>
            Leads will appear here automatically in real-time when users tap Call or WhatsApp on your business listing.
          </Text>
        </View>
      ) : (
        <ScrollView style={styles.listContainer} contentContainerStyle={{ paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
          <Text style={styles.sectionHeader}>Customer Inquiries ({leads.length})</Text>
          {leads.map((lead) => (
            <View key={lead.id} style={styles.card}>
              <View style={styles.cardHeader}>
                <View style={styles.cardHeaderLeft}>
                  <Text style={styles.customerName}>{lead.userName || 'Guest User'}</Text>
                  <Text style={styles.businessScope}>Targeting: {lead.vendorName}</Text>
                </View>
                <View style={styles.cardHeaderRight}>
                  <View style={[
                    styles.methodBadge,
                    { backgroundColor: lead.type === 'whatsapp' ? '#ecfdf5' : '#eff6ff' }
                  ]}>
                    <Ionicons
                      name={lead.type === 'whatsapp' ? 'logo-whatsapp' : 'call'}
                      size={12}
                      color={lead.type === 'whatsapp' ? '#10b981' : '#3b82f6'}
                    />
                    <Text style={[
                      styles.methodBadgeText,
                      { color: lead.type === 'whatsapp' ? '#065f46' : '#1e40af' }
                    ]}>
                      {lead.type === 'whatsapp' ? 'WhatsApp' : 'Call'}
                    </Text>
                  </View>
                </View>
              </View>

              <View style={styles.cardContent}>
                <View style={styles.infoRow}>
                  <View style={styles.infoCol}>
                    <Text style={styles.infoLabel}>PHONE NUMBER</Text>
                    <Text style={styles.infoValue}>{lead.userPhone || 'Not Shared'}</Text>
                  </View>
                  <View style={styles.infoColRight}>
                    <Text style={styles.infoLabel}>CONTACTED ON</Text>
                    <Text style={styles.infoValueDate}>{formatLeadTime(lead.createdAt)}</Text>
                  </View>
                </View>

                {lead.userPhone ? (
                  <>
                    <View style={styles.divider} />
                    <View style={styles.actionRow}>
                      <TouchableOpacity
                        style={[styles.callbackBtn, styles.callColor]}
                        onPress={() => handleCall(lead.userPhone)}
                      >
                        <Ionicons name="call" size={16} color="white" />
                        <Text style={styles.callbackBtnText}>Call Back</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.callbackBtn, styles.whatsappColor]}
                        onPress={() => handleWhatsApp(lead.userPhone)}
                      >
                        <Ionicons name="logo-whatsapp" size={16} color="white" />
                        <Text style={styles.callbackBtnText}>WhatsApp Chat</Text>
                      </TouchableOpacity>
                    </View>
                  </>
                ) : null}
              </View>
            </View>
          ))}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 15,
    backgroundColor: 'white',
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#f8fafc',
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: '#1e293b',
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  loadingText: {
    fontSize: 14,
    color: '#64748b',
    marginTop: 12,
    fontWeight: '600',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 30,
  },
  emptyIconWrap: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: '#eff6ff',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: '#1e293b',
    marginBottom: 10,
    textAlign: 'center',
  },
  emptyDesc: {
    fontSize: 13,
    color: '#64748b',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 25,
  },
  actionBtn: {
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 16,
    backgroundColor: '#3b5fa6',
  },
  actionBtnText: {
    color: 'white',
    fontSize: 15,
    fontWeight: 'bold',
  },
  listContainer: {
    flex: 1,
    padding: 20,
  },
  sectionHeader: {
    fontSize: 14,
    fontWeight: '900',
    color: '#64748b',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 16,
  },
  card: {
    backgroundColor: 'white',
    borderRadius: 20,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    overflow: 'hidden',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.02,
    shadowRadius: 8,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    backgroundColor: '#fdfdfd',
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  cardHeaderLeft: {
    flex: 1,
    marginRight: 10,
  },
  customerName: {
    fontSize: 15,
    fontWeight: '900',
    color: '#1e293b',
  },
  businessScope: {
    fontSize: 11,
    color: '#94a3b8',
    marginTop: 2,
    fontWeight: '600',
  },
  cardHeaderRight: {
    alignItems: 'flex-end',
  },
  methodBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    gap: 4,
  },
  methodBadgeText: {
    fontSize: 10,
    fontWeight: '900',
    textTransform: 'uppercase',
  },
  cardContent: {
    padding: 16,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  infoCol: {
    flex: 1.2,
  },
  infoColRight: {
    flex: 1,
    alignItems: 'flex-end',
  },
  infoLabel: {
    fontSize: 9,
    color: '#94a3b8',
    fontWeight: '900',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  infoValue: {
    fontSize: 14,
    fontWeight: '800',
    color: '#334155',
  },
  infoValueDate: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  divider: {
    height: 1,
    backgroundColor: '#f1f5f9',
    marginVertical: 12,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 12,
  },
  callbackBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 40,
    borderRadius: 10,
    gap: 6,
  },
  callColor: {
    backgroundColor: '#3b82f6',
  },
  whatsappColor: {
    backgroundColor: '#10b981',
  },
  callbackBtnText: {
    color: 'white',
    fontSize: 13,
    fontWeight: 'bold',
  },
});
