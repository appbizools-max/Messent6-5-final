import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  Dimensions,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { auth, db } from '../../services/firebase';
import { collection, query, where, onSnapshot, deleteDoc, doc } from 'firebase/firestore';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Toast from 'react-native-toast-message';

const { width } = Dimensions.get('window');

const toTitleCase = (str: string) => {
  if (!str) return '';
  return str
    .toLowerCase()
    .split(' ')
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
};

export default function MyActivitiesScreen({ navigation, route }: any) {
  const sourceApp = route?.params?.sourceApp || 'Jobs';
  const brandColor = sourceApp === 'Services' ? '#3b5fa6' : '#bc36ad';
  const brandBgColor = sourceApp === 'Services' ? '#e8effb' : '#fdf4ff';
  const brandGradient = sourceApp === 'Services' ? ['#3b5fa6', '#2a4a85'] : ['#bc36ad', '#8b2a7f'];

  const [loading, setLoading] = useState(true);
  const [activities, setActivities] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<'active' | 'expired'>('active');

  useEffect(() => {
    const userId = auth.currentUser?.uid;
    if (!userId) {
      setLoading(false);
      return;
    }

    const q = query(
      collection(db, 'pincode_ads'),
      where('userId', '==', userId)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const ads = snapshot.docs.map(docSnap => ({
        id: docSnap.id,
        ...docSnap.data()
      }));

      // Sort by createdAt descending
      const sortedAds = ads.sort((a: any, b: any) => {
        const dateA = a.createdAt?.toDate ? a.createdAt.toDate() : new Date(a.createdAt || 0);
        const dateB = b.createdAt?.toDate ? b.createdAt.toDate() : new Date(b.createdAt || 0);
        return dateB.getTime() - dateA.getTime();
      });

      setActivities(sortedAds);
      setLoading(false);
    }, (error) => {
      console.error("Error loading activities:", error);
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const getAdStatusBadge = (endDateStr: any) => {
    if (!endDateStr) return { label: 'Active', color: '#10b981', isActive: true };
    
    let end: Date;
    if (endDateStr.seconds) {
      end = new Date(endDateStr.seconds * 1000);
    } else {
      end = new Date(endDateStr);
    }
    
    const isActive = end.getTime() > new Date().getTime();
    return {
      label: isActive ? 'Active' : 'Expired',
      color: isActive ? '#10b981' : '#ef4444',
      isActive
    };
  };

  const getRemainingDays = (endDateStr: any) => {
    if (!endDateStr) return 0;
    let end: Date;
    if (endDateStr.seconds) {
      end = new Date(endDateStr.seconds * 1000);
    } else {
      end = new Date(endDateStr);
    }
    const diffTime = end.getTime() - new Date().getTime();
    if (diffTime <= 0) return 0;
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  };

  const formatAdDate = (endDateStr: any) => {
    if (!endDateStr) return 'N/A';
    let end: Date;
    if (endDateStr.seconds) {
      end = new Date(endDateStr.seconds * 1000);
    } else {
      end = new Date(endDateStr);
    }
    return end.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  };

  const filteredActivities = activities.filter(ad => {
    const badge = getAdStatusBadge(ad.endDate);
    const matchesApp = ad.sourceApp === sourceApp;
    return matchesApp && (activeTab === 'active' ? badge.isActive : !badge.isActive);
  });

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <StatusBar style="dark" />
      
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color="#1e293b" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>My Ad Campaigns</Text>
        <TouchableOpacity style={[styles.createAdBtn, { backgroundColor: brandBgColor }]} onPress={() => navigation.navigate('PostAd', { sourceApp })}>
          <Ionicons name="add" size={24} color={brandColor} />
        </TouchableOpacity>
      </View>

      {/* Tabs Row */}
      <View style={styles.tabsContainer}>
        <TouchableOpacity
          style={[styles.tabButton, activeTab === 'active' && { borderBottomColor: brandColor }]}
          onPress={() => setActiveTab('active')}
        >
          <Text style={[styles.tabText, activeTab === 'active' && { color: brandColor }]}>
            Active ({activities.filter(ad => ad.sourceApp === sourceApp && getAdStatusBadge(ad.endDate).isActive).length})
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tabButton, activeTab === 'expired' && { borderBottomColor: brandColor }]}
          onPress={() => setActiveTab('expired')}
        >
          <Text style={[styles.tabText, activeTab === 'expired' && { color: brandColor }]}>
            Expired ({activities.filter(ad => ad.sourceApp === sourceApp && !getAdStatusBadge(ad.endDate).isActive).length})
          </Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={brandColor} />
          <Text style={[styles.loadingText, { color: brandColor }]}>Loading campaigns...</Text>
        </View>
      ) : filteredActivities.length === 0 ? (
        <ScrollView contentContainerStyle={styles.emptyContainer} showsVerticalScrollIndicator={false}>
          <View style={styles.emptyStateCard}>
            <View style={[styles.emptyIconWrap, { backgroundColor: brandBgColor }]}>
              <Ionicons name="megaphone-outline" size={60} color="#cbd5e1" />
            </View>
            <Text style={styles.emptyTitle}>
              No {activeTab === 'active' ? 'Active' : 'Expired'} Campaigns
            </Text>
            <Text style={styles.emptyDesc}>
              {activeTab === 'active'
                ? 'Create a targeted pincode ad campaign to promote your jobs or services to candidates in specific areas.'
                : 'Your expired ad campaigns will appear here.'}
            </Text>
            {activeTab === 'active' && (
              <TouchableOpacity onPress={() => navigation.navigate('PostAd', { sourceApp })}>
                <LinearGradient
                  colors={brandGradient as any}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={[styles.emptyBtn, { shadowColor: brandColor }]}
                >
                  <Text style={styles.emptyBtnText}>Launch First Campaign</Text>
                </LinearGradient>
              </TouchableOpacity>
            )}
          </View>
        </ScrollView>
      ) : (
        <ScrollView style={styles.listContainer} contentContainerStyle={{ paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
          {filteredActivities.map((ad) => {
            const badge = getAdStatusBadge(ad.endDate);
            const remainingDays = getRemainingDays(ad.endDate);
            
            return (
              <View key={ad.id} style={styles.card}>
                <View style={styles.cardHeader}>
                  <View style={styles.cardHeaderLeft}>
                    <Text style={styles.cardPlanTitle}>
                      {ad.plan === 'week' ? 'Weekly Promo Plan' : 'Monthly Promo Plan'}
                    </Text>
                    <Text style={styles.cardDate}>
                      Placed on: {ad.createdAt?.toDate ? formatAdDate(ad.createdAt.toDate()) : 'N/A'}
                    </Text>
                  </View>
                  <View style={styles.cardHeaderRight}>
                    <View style={[styles.statusBadge, { backgroundColor: badge.color + '15' }]}>
                      <Text style={[styles.statusBadgeText, { color: badge.color }]}>{badge.label}</Text>
                    </View>
                  </View>
                </View>

                {ad.imageUrl ? (
                  <View style={styles.adImageWrapper}>
                    <Image source={{ uri: ad.imageUrl }} style={styles.adImage} />
                  </View>
                ) : (
                  <View style={styles.noImagePlaceholder}>
                    <Ionicons name="image-outline" size={32} color="#94a3b8" />
                    <Text style={styles.noImageText}>No image banner uploaded</Text>
                  </View>
                )}

                <View style={styles.cardContent}>
                  {/* Targeting Info */}
                  <View style={styles.infoRow}>
                    <View style={styles.infoCol}>
                      <Text style={styles.infoLabel}>TARGETING AREA</Text>
                      <Text style={styles.infoValue}>
                        {ad.targetType === 'state' ? `State-wide (${toTitleCase(ad.targetState || '')})` : 
                         ad.targetType === 'district' ? `District-wide (${toTitleCase(ad.targetDistrict || '')})` : 
                         `${ad.pincodeCount || ad.pincodes?.length || 1} Pincode(s)`}
                      </Text>
                    </View>
                    <View style={styles.infoColRight}>
                      <Text style={styles.infoLabel}>AMOUNT PAID</Text>
                      <Text style={styles.infoValueAmount}>₹{ad.amountPaid || 99}</Text>
                    </View>
                  </View>

                  <View style={styles.divider} />

                  {/* Validity Info */}
                  <View style={styles.infoRow}>
                    <View style={styles.infoCol}>
                      <Text style={styles.infoLabel}>END DATE</Text>
                      <Text style={styles.infoValueDate}>{formatAdDate(ad.endDate)}</Text>
                    </View>
                    {badge.isActive && (
                      <View style={styles.infoColRight}>
                        <Text style={styles.infoLabel}>REMAINING</Text>
                        <Text style={styles.infoValueDays}>{remainingDays} Day(s)</Text>
                      </View>
                    )}
                  </View>
                </View>
              </View>
            );
          })}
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
  createAdBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#fdf4ff',
    justifyContent: 'center',
    alignItems: 'center',
  },
  tabsContainer: {
    flexDirection: 'row',
    backgroundColor: 'white',
    paddingHorizontal: 15,
    paddingVertical: 5,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  tabButton: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    borderBottomWidth: 3,
    borderBottomColor: 'transparent',
  },
  tabButtonActive: {
    borderBottomColor: '#bc36ad',
  },
  tabText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#64748b',
  },
  tabTextActive: {
    color: '#bc36ad',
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
    flexGrow: 1,
    justifyContent: 'center',
    padding: 20,
  },
  emptyStateCard: {
    backgroundColor: 'white',
    borderRadius: 24,
    padding: 30,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.02,
    shadowRadius: 8,
  },
  emptyIconWrap: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: '#fdf4ff',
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
  emptyBtn: {
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 16,
    elevation: 3,
    shadowColor: '#bc36ad',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
  },
  emptyBtnText: {
    color: 'white',
    fontSize: 15,
    fontWeight: 'bold',
  },
  listContainer: {
    flex: 1,
    padding: 20,
  },
  card: {
    backgroundColor: 'white',
    borderRadius: 20,
    marginBottom: 20,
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
  },
  cardPlanTitle: {
    fontSize: 14,
    fontWeight: '900',
    color: '#1e293b',
  },
  cardDate: {
    fontSize: 11,
    color: '#94a3b8',
    marginTop: 2,
    fontWeight: '600',
  },
  cardHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  statusBadgeText: {
    fontSize: 10,
    fontWeight: '900',
    textTransform: 'uppercase',
  },
  deleteBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#fee2e2',
    justifyContent: 'center',
    alignItems: 'center',
  },
  adImageWrapper: {
    width: '100%',
    height: 150,
    backgroundColor: '#f1f5f9',
  },
  adImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  noImagePlaceholder: {
    width: '100%',
    height: 120,
    backgroundColor: '#f8fafc',
    justifyContent: 'center',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    gap: 6,
  },
  noImageText: {
    fontSize: 12,
    color: '#94a3b8',
    fontWeight: '600',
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
    flex: 1,
  },
  infoColRight: {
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
  infoValueAmount: {
    fontSize: 16,
    fontWeight: '900',
    color: '#10b981',
  },
  infoValueDate: {
    fontSize: 14,
    fontWeight: '800',
    color: '#475569',
  },
  infoValueDays: {
    fontSize: 14,
    fontWeight: '900',
    color: '#d97706',
  },
  divider: {
    height: 1,
    backgroundColor: '#f1f5f9',
    marginVertical: 12,
  },
});
