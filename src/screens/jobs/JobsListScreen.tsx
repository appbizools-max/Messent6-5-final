import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  Image,
  ActivityIndicator,
  StatusBar,
  RefreshControl,
  Alert,
  Modal,
  Dimensions,
  ScrollView,
  Linking,
  Share
} from 'react-native';
import { Ionicons, MaterialCommunityIcons, FontAwesome5 } from '@expo/vector-icons';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { db, auth } from '../../services/firebase';
import { collection, query, onSnapshot, doc, getDoc } from 'firebase/firestore';
import { useTranslation } from 'react-i18next';
import { LinearGradient } from 'expo-linear-gradient';

const AP_DISTRICTS = [
  'Anantapur', 'Chittoor', 'East Godavari', 'Guntur', 'Krishna', 'Kurnool', 
  'Prakasam', 'Srikakulam', 'Sri Potti Sriramulu Nellore', 'Visakhapatnam', 
  'Vizianagaram', 'West Godavari', 'YSR Kadapa', 'Parvathipuram Manyam', 
  'Alluri Sitharama Raju', 'Anakapalli', 'Kakinada', 'Konaseema', 'Eluru', 
  'NTR', 'Bapatla', 'Palnadu', 'Nandyal', 'Sri Sathya Sai', 'Annamayya', 'Tirupati'
];

const TELANGANA_DISTRICTS = [
  'Adilabad', 'Bhadradri Kothagudem', 'Hanumakonda', 'Hyderabad', 'Jagtial', 
  'Jangaon', 'Jayashankar Bhupalpally', 'Jogulamba Gadwal', 'Kamareddy', 
  'Karimnagar', 'Khammam', 'Kumuram Bheem Asifabad', 'Mahabubabad', 'Mahabubnagar', 
  'Mancherial', 'Medak', 'Medchal-Malkajgiri', 'Mulugu', 'Nagarkurnool', 'Nalgonda', 
  'Narayanpet', 'Nirmal', 'Nizamabad', 'Peddapalli', 'Rajanna Sircilla', 'Ranga Reddy', 
  'Sangareddy', 'Siddipet', 'Suryapet', 'Vikarabad', 'Wanaparthy', 'Warangal', 'Yadadri Bhuvanagiri'
];

const ALL_LOCATIONS = ['All Locations', ...AP_DISTRICTS, ...TELANGANA_DISTRICTS].sort((a, b) => {
  if (a === 'All Locations') return -1;
  if (b === 'All Locations') return 1;
  return a.localeCompare(b);
});

const JOB_CATEGORIES = [
  'All Categories', 'Private Jobs', 'Central Govt', 'State Govt', // Government job categories first
  'Software Development', 'Graphic Design', 'Digital Marketing', 
  'Sales & Marketing', 'Customer Support', 'Accounting', 
  'Teaching/Education', 'Construction/Civil', 'Other'
];

const JOB_TYPES = ['All Types', 'Full Time', 'Part Time', 'Contract', 'Freelance', 'Internship', 'Work From Home'];
const EXPERIENCE_RANGES = ['All Experience', 'Fresher', '1-2 Years', '2-5 Years', '5+ Years'];

export default function JobsListScreen({ route, navigation }: any) {
  const { t } = useTranslation();
  const { width } = Dimensions.get('window');
  const insets = useSafeAreaInsets();
  const { category } = route?.params || { category: 'Private Jobs' };

  const [jobs, setJobs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [userCity, setUserCity] = useState<string | null>(null);
  const [userDistrict, setUserDistrict] = useState<string>('');

  // Filter States
  const [selectedLocation, setSelectedLocation] = useState<string>('All Locations');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>('All Categories');
  const [selectedGovtFilter, setSelectedGovtFilter] = useState<string>('All'); // Government sub-filter: All, Paperkey, Result, Jobs
  
  // Set category filter when category prop changes
  useEffect(() => {
    if (category && category !== 'View all' && category !== 'All Jobs' && category !== 'All Categories') {
      setSelectedCategoryFilter(category);
      
      // Reset type and experience filters for government categories
      if (category === 'Central Govt' || category === 'State Govt' ||
          category === t('jobs.central_govt') || category === t('jobs.state_govt')) {
        setSelectedType('All Types');
        setSelectedExperience('All Experience');
        setSelectedGovtFilter('All');
      }
    } else {
      // Default to Private Jobs when no specific category given
      setSelectedCategoryFilter('Private Jobs');
    }
  }, [category, t]);

  // Fetch user's city from Firestore and auto-set as default location for Private Jobs
  useEffect(() => {
    const fetchUserCity = async () => {
      try {
        const userId = auth.currentUser?.uid;
        if (!userId) return;
        const userDoc = await getDoc(doc(db, 'users', userId));
        if (userDoc.exists()) {
          const data = userDoc.data();
          const city = data?.city || '';
          if (city) {
            setUserCity(city);
            setUserDistrict(city.toLowerCase());
          }
        }
      } catch (e) {
        console.error('Error fetching user city:', e);
      }
    };
    fetchUserCity();
  }, []);

  // Auto-set location to user's city as the default when loaded
  useEffect(() => {
    if (userCity) {
      setSelectedLocation(userCity);
    }
  }, [userCity]);
  const [selectedType, setSelectedType] = useState<string>('All Types');
  const [selectedExperience, setSelectedExperience] = useState<string>('All Experience');

  // Check if current category is a government job category (admin panel only)
  const isGovernmentCategory = selectedCategoryFilter === 'Central Govt' || selectedCategoryFilter === 'State Govt' || 
                                selectedCategoryFilter === t('jobs.central_govt') || selectedCategoryFilter === t('jobs.state_govt');

  // Modal Visibility States
  const [filterModal, setFilterModal] = useState<'' | 'location' | 'category' | 'type' | 'experience'>('');
  const [searchDistrictQuery, setSearchDistrictQuery] = useState('');
  const [selectedState, setSelectedState] = useState<'Andhra Pradesh' | 'Telangana' | null>(null);


  useEffect(() => {
    // Listen to all active jobs real-time
    const q = query(collection(db, 'jobs'));

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const allJobs = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      
      const visibleSortedJobs = allJobs
        .filter((j: any) => {
          if (j.status === 'Hidden' || j.status === 'Inactive') return false;
          
          // 30 days expiry limit for User-posted jobs
          if (j.source === 'User' || j.postedBy) {
            if (j.expiryDate) {
              const exp = j.expiryDate.toDate ? j.expiryDate.toDate() : new Date(j.expiryDate);
              if (exp < new Date()) return false;
            } else if (j.createdAt) {
              const created = j.createdAt.toDate ? j.createdAt.toDate() : new Date(j.createdAt);
              const diffDays = (new Date().getTime() - created.getTime()) / (1000 * 3600 * 24);
              if (diffDays > 30) return false;
            }
          }
          return true;
        })
        .sort((a: any, b: any) => {
          const getDistrict = (loc: string) => (loc || '').split(',')[0].trim().toLowerCase();
          const aDistrict = getDistrict(a.location);
          const bDistrict = getDistrict(b.location);
          const aInDistrict = userDistrict && (aDistrict.includes(userDistrict) || userDistrict.includes(aDistrict));
          const bInDistrict = userDistrict && (bDistrict.includes(userDistrict) || userDistrict.includes(bDistrict));

          // Priority 1: Top Visibility + user's district → absolute top
          if (a.isTopVisibility && aInDistrict && !(b.isTopVisibility && bInDistrict)) return -1;
          if (b.isTopVisibility && bInDistrict && !(a.isTopVisibility && aInDistrict)) return 1;

          // Priority 2: Any Top Visibility
          if (a.isTopVisibility && !b.isTopVisibility) return -1;
          if (!a.isTopVisibility && b.isTopVisibility) return 1;

          // Priority 3: User's district jobs first
          if (aInDistrict && !bInDistrict) return -1;
          if (!aInDistrict && bInDistrict) return 1;

          // Priority 4: Date descending
          const dateA = a.createdAt?.toDate ? a.createdAt.toDate() : new Date(a.createdAt || 0);
          const dateB = b.createdAt?.toDate ? b.createdAt.toDate() : new Date(b.createdAt || 0);
          return dateB - dateA;
        });

      setJobs(visibleSortedJobs);
      setLoading(false);
      setRefreshing(false);
    }, (error) => {
      console.error("Error fetching jobs:", error);
      setLoading(false);
      setRefreshing(false);
    });

    return () => unsubscribe();
  }, [userDistrict]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    // Reload state triggers react listener naturally
  }, []);

  const currentUserId = auth.currentUser?.uid;
  const isPrivateCategory = selectedCategoryFilter === 'Private Jobs';

  // Fuzzy district match helper (same logic as Recent Notifications)
  const districtMatches = (jobLocation: string, targetDistrict: string): boolean => {
    if (!targetDistrict) return true; // no filter set, show all
    const jobDistrict = (jobLocation || '').split(',')[0].trim().toLowerCase();
    if (!jobDistrict) return false;
    if (jobDistrict.includes(targetDistrict) || targetDistrict.includes(jobDistrict)) return true;
    const userFirst = targetDistrict.split(' ')[0];
    const jobFirst = jobDistrict.split(' ')[0];
    if (userFirst.length > 3 && (jobDistrict.includes(userFirst) || targetDistrict.includes(jobFirst))) return true;
    return false;
  };

  const filteredJobs = jobs.filter(job => {
    // 1. Search Query Filter
    const matchesSearch = searchQuery === '' || 
      job.title?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      job.company?.toLowerCase().includes(searchQuery.toLowerCase());
      
    const selectedLocationLower = selectedLocation?.toLowerCase() || '';
    const selectedLocationBase = selectedLocationLower ? selectedLocationLower.split(',')[0].trim() : '';

    // 2. Location Filter
    // For Private Jobs: always show own jobs + fuzzy district match
    let matchesLocation: boolean;
    if (isGovernmentCategory) {
      matchesLocation = true; // govt jobs are national, no location filter
    } else if (selectedLocation === 'All Locations') {
      matchesLocation = true;
    } else if (isPrivateCategory && currentUserId && job.postedBy === currentUserId) {
      matchesLocation = true; // always show own posted jobs
    } else {
      // Use fuzzy district match (same as Recent Notifications)
      const districtFilter = selectedLocationBase || selectedLocationLower;
      matchesLocation = districtMatches(job.location || '', districtFilter);
    }
      
    // 3. Category Filter
    let matchesCategory = selectedCategoryFilter === 'All Categories' || 
      selectedCategoryFilter === 'All Jobs';
    
    if (!matchesCategory && job.category) {
      const jobCategory = job.category.toLowerCase();
      const filterCategory = selectedCategoryFilter.toLowerCase();
      
      if (filterCategory === 'private jobs') {
        // Show ALL user-posted jobs under Private Jobs (any subcategory)
        matchesCategory = job.source === 'User' ||
                        jobCategory === 'private jobs' || 
                        jobCategory.includes('private');
      } else if (filterCategory === 'central govt') {
        matchesCategory = jobCategory === 'central govt' || 
                        (jobCategory.includes('central') && 
                         (jobCategory.includes('govt') || jobCategory.includes('government')));
      } else if (filterCategory === 'state govt') {
        matchesCategory = jobCategory === 'state govt' || 
                        (jobCategory.includes('state') && 
                         (jobCategory.includes('govt') || jobCategory.includes('government'))) &&
                        !jobCategory.includes('central');
      } else {
        matchesCategory = jobCategory === filterCategory || 
                        jobCategory.includes(filterCategory);
      }
    }

    // 3.1. Source Filter
    let matchesSource = true;
    if (isGovernmentCategory && matchesCategory) {
      matchesSource = job.source === 'Admin' || job.source === 'User' || !job.source;
    } else if (isPrivateCategory && matchesCategory) {
      matchesSource = job.source === 'User' || job.source !== 'Admin';
    }

    // 3.2. Government Sub-Filter (Paperkey, Result, Jobs)
    let matchesGovtFilter = true;
    if (isGovernmentCategory && selectedGovtFilter !== 'All') {
      const jobType = (job.jobType || job.type || '').toLowerCase();
      const filterType = selectedGovtFilter.toLowerCase();
      if (filterType === 'paperkey') {
        matchesGovtFilter = jobType.includes('paper') || jobType.includes('key') || jobType.includes('exam');
      } else if (filterType === 'result') {
        matchesGovtFilter = jobType.includes('result') || jobType.includes('outcome');
      } else if (filterType === 'jobs') {
        matchesGovtFilter = jobType.includes('job') || jobType.includes('vacancy') || jobType.includes('recruitment');
      }
    }
      
    // 4. Job Type Filter - Skip for government categories
    let matchesType = true;
    if (!isGovernmentCategory) {
      matchesType = selectedType === 'All Types' || 
        (job.jobType && job.jobType.toLowerCase() === selectedType.toLowerCase());
    }
      
    // 5. Work Experience Filter - Skip for government categories
    let matchesExperience = selectedExperience === 'All Experience';
    if (!matchesExperience && job.experience) {
      const expStr = job.experience.toLowerCase();
      if (selectedExperience === 'Fresher') {
        matchesExperience = expStr.includes('fresh') || expStr.includes('0') || expStr.includes('no');
      } else if (selectedExperience === '1-2 Years') {
        matchesExperience = expStr.includes('1') || expStr.includes('2');
      } else if (selectedExperience === '2-5 Years') {
        matchesExperience = expStr.includes('2') || expStr.includes('3') || expStr.includes('4') || expStr.includes('5');
      } else if (selectedExperience === '5+ Years') {
        matchesExperience = expStr.includes('5') || expStr.includes('6') || expStr.includes('7') || expStr.includes('8') || expStr.includes('9') || expStr.includes('10');
      }
    }

    return matchesSearch && matchesLocation && matchesCategory && matchesSource && matchesGovtFilter && matchesType && matchesExperience;
  });

  const getStatusBadge = (status: string) => {
    if (status === 'Expired') return { label: t('jobs_list.closed'), color: '#EF4444' };
    if (status === 'Soon') return { label: t('jobs_list.ending_soon'), color: '#F59E0B' };
    return { label: t('jobs_list.active'), color: '#10B981' };
  };

  const renderJobItem = ({ item }: any) => {
    const badge = getStatusBadge(item.status);

    // Special layout for government jobs - social-media style feed
    if (isGovernmentCategory) {
      return (
        <View style={styles.socialMediaFeedCard}>
          {/* Large Hero Image - Landscape Banner */}
          <Image
            source={{ uri: item.imageUrl }}
            style={styles.socialMediaHeroImage}
            resizeMode="cover"
          />

          {/* Job Title - Bold Typography */}
          <Text style={styles.socialMediaJobTitle}>{item.title}</Text>

          {/* Action Buttons - Get Info, Help to Apply & Share */}
          <View style={styles.actionButtonsRow}>
            <TouchableOpacity
              style={[styles.whatsappActionButton, { backgroundColor: '#FDF4FF', borderColor: '#fae8ff' }]}
              onPress={() => {
                const phoneNumber = item.contactNumber || '';
                if (phoneNumber) {
                  const message = `Hello, I'm interested in the "${item.title}" position. Please provide more details.`;
                  Linking.openURL(`whatsapp://send?phone=${phoneNumber}&text=${encodeURIComponent(message)}`);
                }
              }}
            >
              <Ionicons name="document-text-outline" size={14} color="#bc36ad" />
              <Text style={[styles.whatsappButtonText, { color: '#bc36ad' }]}>Get Info</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.whatsappActionButton, { backgroundColor: '#E8F5E9', borderColor: '#C8E6C9' }]}
              onPress={() => {
                const phoneNumber = item.contactNumber || '';
                if (phoneNumber) {
                  const message = `Hello, I need help applying for the "${item.title}" position. Please guide me.`;
                  Linking.openURL(`whatsapp://send?phone=${phoneNumber}&text=${encodeURIComponent(message)}`);
                }
              }}
            >
              <FontAwesome5 name="whatsapp" size={14} color="#2E7D32" />
              <Text style={[styles.whatsappButtonText, { color: '#2E7D32' }]}>Help to Apply</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.whatsappActionButton, { backgroundColor: '#FDF4FF', borderColor: '#fae8ff' }]}
              onPress={async () => {
                try {
                  const shareContent = `${item.title}\n\n${item.description || ''}\n\nApply now!`;
                  await Share.share({
                    message: shareContent,
                  });
                } catch (error) {
                  console.error('Error sharing:', error);
                }
              }}
            >
              <Ionicons name="share-social-outline" size={14} color="#bc36ad" />
              <Text style={[styles.whatsappButtonText, { color: '#bc36ad' }]}>Share</Text>
            </TouchableOpacity>
          </View>
        </View>
      );
    }

    // Standard layout for private jobs
    return (
      <TouchableOpacity
        activeOpacity={0.7}
        style={[styles.premiumCard, item.status === 'Expired' && { opacity: 0.7 }]}
        onPress={() => navigation.navigate('JobDetail', { jobId: item.id })}
      >
        <View style={styles.cardMain}>
          <View style={styles.cardLogoContainer}>
            <View style={styles.cardLogoInner}>
              {item.imageUrl ? (
                <Image source={{ uri: item.imageUrl }} style={styles.fullImage} resizeMode="cover" />
              ) : (
                <MaterialCommunityIcons name="bank" size={24} color="#bc36ad" />
              )}
            </View>
            {item.isVerified && (
              <View style={styles.cardVerifiedBadge}>
                <MaterialCommunityIcons name="check-decagram" size={10} color="#fff" />
              </View>
            )}
          </View>

          <View style={styles.cardInfo}>
            <View style={styles.cardTitleRow}>
              <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: 8 }}>
                <Text style={[styles.cardTitle, { flexShrink: 1 }]} numberOfLines={1}>{item.title}</Text>
                {(item.isGenuineVerified || item.isVerified) && (
                  <Ionicons name="checkmark-circle" size={14} color="#10b981" style={{ marginLeft: 4 }} />
                )}
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                {item.isUrgentHiring && (
                  <View style={{ backgroundColor: '#fef3c7', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 5, flexDirection: 'row', alignItems: 'center', gap: 2 }}>
                    <Ionicons name="flash" size={9} color="#d97706" />
                    <Text style={{ fontSize: 8, fontWeight: '900', color: '#d97706' }}>URGENT</Text>
                  </View>
                )}
                <View style={[styles.cardTypeChip, { backgroundColor: '#f3e8ff' }]}>
                   <Text style={styles.cardTypeChipText}>{item.type?.split(' ')[0] || item.jobType?.split(' ')[0] || 'FT'}</Text>
                </View>
              </View>
            </View>

            <View style={styles.cardCompanyRow}>
              <Text style={styles.cardCompany} numberOfLines={1}>{item.company}</Text>
              {badge && (
                <View style={[styles.cardStatusBadge, { backgroundColor: badge.color + '15' }]}>
                  <Text style={[styles.cardStatusText, { color: badge.color }]}>{badge.label}</Text>
                </View>
              )}
            </View>

            {item.address && (
              <View style={[styles.cardCompanyRow, { marginTop: 4 }]}>
                <Ionicons name="map-outline" size={12} color="#bc36ad" style={{ marginRight: 4 }} />
                <Text style={[styles.cardCompany, { color: '#bc36ad', fontSize: 11, fontWeight: '700' }]} numberOfLines={1}>
                  {item.address}
                </Text>
              </View>
            )}

            <View style={styles.cardMetaRow}>
              <View style={styles.cardMetaItem}>
                <Ionicons name="location-outline" size={12} color="#94a3b8" />
                <Text style={styles.cardMetaText}>{item.location?.split(',')[0]}</Text>
              </View>
              <View style={styles.cardMetaDivider} />
              <View style={styles.cardMetaItem}>
                <Ionicons name="briefcase-outline" size={12} color="#94a3b8" />
                <Text style={styles.cardMetaText}>{item.experience || t('jobs_list.fresher')}</Text>
              </View>
              <View style={styles.cardMetaDivider} />
              <View style={styles.cardMetaItem}>
                <Ionicons name="time-outline" size={12} color="#94a3b8" />
                <Text style={styles.cardMetaText}>{item.lastDate ? t('jobs_list.ending_soon') : t('jobs_list.active')}</Text>
              </View>
            </View>
          </View>
        </View>

        <View style={styles.cardFooter}>
          <View style={styles.cardSalaryContainer}>
             <Text style={styles.cardSalaryLabel}>{t('jobs_list.est_salary')}</Text>
             <Text style={styles.cardSalaryValue}>{item.salary || t('jobs_list.negotiable')}</Text>
          </View>
          <View style={styles.cardActionBtn}>
             <Text style={styles.cardActionText}>{t('jobs_list.view_details')}</Text>
             <Ionicons name="chevron-forward" size={12} color="#bc36ad" />
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  const getActiveFilterCount = () => {
    let count = 0;
    if (selectedLocation !== 'All Locations') count++;
    if (selectedCategoryFilter !== 'All Categories' && selectedCategoryFilter !== 'All Jobs') count++;
    if (selectedType !== 'All Types') count++;
    if (selectedExperience !== 'All Experience') count++;
    return count;
  };

  const clearFilters = () => {
    setSelectedLocation(userCity || 'All Locations');
    setSelectedCategoryFilter('All Categories');
    setSelectedType('All Types');
    setSelectedExperience('All Experience');
    setSelectedGovtFilter('All');
    setSearchQuery('');
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#fff" />
      
      {/* Header - Reduced height, cleaner design */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
            <Ionicons name="chevron-back" size={22} color="#1E293B" />
          </TouchableOpacity>
          <View>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {selectedCategoryFilter === 'All Categories' ? 'Search Jobs' : selectedCategoryFilter}
            </Text>
            <Text style={styles.headerSubtitle}>{filteredJobs.length} {t('jobs_list.vacancies')}</Text>
          </View>
        </View>
      </View>

      {/* Standalone Search Bar with Reduced Height */}
      <View style={styles.searchBarContainer}>
        <View style={styles.searchRow}>
          <Ionicons name="search" size={16} color="#bc36ad" style={styles.searchIcon} />
          <TextInput
            style={styles.searchInput}
            placeholder={t('jobs_list.search_placeholder')}
            placeholderTextColor="#94A3B8"
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery !== '' && (
            <TouchableOpacity onPress={() => setSearchQuery('')} style={styles.clearSearchBtn}>
              <Ionicons name="close-circle" size={16} color="#94A3B8" />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Unified Filter Card Box */}
      <View style={styles.unifiedFilterContainer}>
        <View style={[styles.unifiedFilterCard, isGovernmentCategory && styles.flatFilterCard]}>
          {/* Bottom Row: Controls */}
          {isGovernmentCategory ? (
            <View style={styles.unifiedBottomRow}>
              {/* Category selector tag inside the box */}
              <TouchableOpacity 
                style={styles.unifiedCategoryTag}
                onPress={() => setFilterModal('category')}
                activeOpacity={0.7}
              >
                <Ionicons name="grid" size={12} color="#bc36ad" />
                <Text style={styles.unifiedCategoryTagText} numberOfLines={1}>{selectedCategoryFilter}</Text>
                <Ionicons name="chevron-down" size={10} color="#bc36ad" />
              </TouchableOpacity>

              {/* Segmented Control for Govt Sub-filters */}
              <View style={styles.segmentedControl}>
                {[
                  { id: 'All', label: 'All' },
                  { id: 'Jobs', label: 'Jobs' },
                  { id: 'Paperkey', label: 'Paper' },
                  { id: 'Result', label: 'Results' }
                ].map(chip => (
                  <TouchableOpacity
                    key={chip.id}
                    style={[
                      styles.segmentButton,
                      selectedGovtFilter === chip.id && styles.segmentButtonActive
                    ]}
                    onPress={() => setSelectedGovtFilter(chip.id)}
                    activeOpacity={0.7}
                  >
                    <Text style={[
                      styles.segmentText,
                      selectedGovtFilter === chip.id && styles.segmentTextActive
                    ]}>
                      {chip.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* Clear All action inside the box if active */}
              {(selectedLocation !== 'All Locations' || selectedGovtFilter !== 'All' || searchQuery !== '') && (
                <TouchableOpacity onPress={clearFilters} style={styles.unifiedClearTextBtn} activeOpacity={0.7}>
                  <Text style={styles.unifiedClearText}>Clear</Text>
                </TouchableOpacity>
              )}
            </View>
          ) : (
            /* Non-govt category controls */
            <View style={styles.unifiedBottomRow}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pillsContentInline}>
                {/* Clear All pill */}
                {(selectedLocation !== 'All Locations' || (selectedCategoryFilter !== 'All Categories' && selectedCategoryFilter !== 'All Jobs') || selectedType !== 'All Types' || selectedExperience !== 'All Experience') && (
                  <TouchableOpacity
                    style={[styles.filterPillInline, { backgroundColor: '#fee2e2', borderColor: '#ef4444' }]}
                    onPress={clearFilters}
                    activeOpacity={0.7}
                  >
                    <Text style={[styles.pillTextInline, { color: '#ef4444' }]}>Clear All</Text>
                  </TouchableOpacity>
                )}

                {/* Location pill */}
                <TouchableOpacity 
                  style={[styles.filterPillInline, selectedLocation !== 'All Locations' && styles.activePillInline]}
                  onPress={() => setFilterModal('location')}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.pillTextInline, selectedLocation !== 'All Locations' && styles.activePillTextInline]}>
                    {selectedLocation}
                  </Text>
                  <Ionicons name="chevron-down" size={10} color={selectedLocation !== 'All Locations' ? 'white' : '#bc36ad'} />
                </TouchableOpacity>

                {/* Category pill */}
                <TouchableOpacity 
                  style={[styles.filterPillInline, selectedCategoryFilter !== 'All Categories' && selectedCategoryFilter !== 'All Jobs' && styles.activePillInline]}
                  onPress={() => setFilterModal('category')}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.pillTextInline, selectedCategoryFilter !== 'All Categories' && selectedCategoryFilter !== 'All Jobs' && styles.activePillTextInline]}>
                    {selectedCategoryFilter}
                  </Text>
                  <Ionicons name="chevron-down" size={10} color={selectedCategoryFilter !== 'All Categories' && selectedCategoryFilter !== 'All Jobs' ? 'white' : '#bc36ad'} />
                </TouchableOpacity>

                {/* Job Type pill */}
                <TouchableOpacity 
                  style={[styles.filterPillInline, selectedType !== 'All Types' && styles.activePillInline]}
                  onPress={() => setFilterModal('type')}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.pillTextInline, selectedType !== 'All Types' && styles.activePillTextInline]}>
                    {selectedType}
                  </Text>
                  <Ionicons name="chevron-down" size={10} color={selectedType !== 'All Types' ? 'white' : '#bc36ad'} />
                </TouchableOpacity>

                {/* Experience pill */}
                <TouchableOpacity 
                  style={[styles.filterPillInline, selectedExperience !== 'All Experience' && styles.activePillInline]}
                  onPress={() => setFilterModal('experience')}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.pillTextInline, selectedExperience !== 'All Experience' && styles.activePillTextInline]}>
                    {selectedExperience}
                  </Text>
                  <Ionicons name="chevron-down" size={10} color={selectedExperience !== 'All Experience' ? 'white' : '#bc36ad'} />
                </TouchableOpacity>
              </ScrollView>
            </View>
          )}
        </View>
      </View>

      {loading ? (
        <View style={styles.loaderContainer}>
          <ActivityIndicator size="large" color="#bc36ad" />
        </View>
      ) : (
        <FlatList
          data={filteredJobs}
          renderItem={renderJobItem}
          keyExtractor={item => item.id}
          contentContainerStyle={{ ...styles.listContent, paddingBottom: 40 + insets.bottom, paddingTop: 8 }}
          showsVerticalScrollIndicator={false}
          scrollEventThrottle={16}
          decelerationRate="normal"
          refreshControl={
            <RefreshControl 
              refreshing={refreshing} 
              onRefresh={onRefresh} 
              colors={['#bc36ad']}
              tintColor="#bc36ad" 
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <MaterialCommunityIcons name="text-box-search-outline" size={60} color="#E2E8F0" />
              <Text style={styles.emptyText}>
                {isGovernmentCategory 
                  ? "No government job listings available. These are managed by admin panel." 
                  : "No job listings match your active filters."}
              </Text>
            </View>
          }
        />
      )}

      {/* Filter Selection Modal */}
      <Modal visible={filterModal !== ''} animationType="slide" transparent={true}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                {filterModal === 'location' && selectedState !== null && (
                  <TouchableOpacity 
                    onPress={() => {
                      setSelectedState(null);
                      setSearchDistrictQuery('');
                    }}
                    style={{ marginRight: 4, padding: 4 }}
                  >
                    <Ionicons name="arrow-back" size={24} color="#bc36ad" />
                  </TouchableOpacity>
                )}
                <Text style={styles.modalTitle}>
                  {filterModal === 'location' 
                    ? (selectedState === null ? 'Select State' : `${selectedState} Districts`)
                    : `Select ${filterModal === 'category' ? 'Job Category' : filterModal === 'type' ? 'Job Type' : 'Experience'}`
                  }
                </Text>
              </View>
              <TouchableOpacity onPress={() => {
                setFilterModal('');
                setSelectedState(null);
                setSearchDistrictQuery('');
              }}>
                <Ionicons name="close-circle" size={32} color="#94a3b8" />
              </TouchableOpacity>
            </View>

            {filterModal === 'location' && selectedState === null ? (
              /* Region Selection Screen */
              <View style={styles.stateSelectionContainer}>
                <Text style={styles.stateHelpText}>Select a region to choose the exact location:</Text>
                
                {/* Special "All Locations" Option */}
                <TouchableOpacity 
                  style={[styles.allLocationsBtn, selectedLocation === 'All Locations' && styles.selectedAllLocationsBtn]} 
                  activeOpacity={0.8}
                  onPress={() => {
                    setSelectedLocation('All Locations');
                    setFilterModal('');
                  }}
                >
                  <Ionicons name="globe-outline" size={20} color={selectedLocation === 'All Locations' ? '#bc36ad' : '#64748b'} />
                  <Text style={[styles.allLocationsText, selectedLocation === 'All Locations' && styles.selectedAllLocationsText]}>All Locations (Anywhere)</Text>
                  {selectedLocation === 'All Locations' && <Ionicons name="checkmark-circle" size={20} color="#bc36ad" />}
                </TouchableOpacity>

                <View style={styles.stateCardsColumn}>
                  {/* Andhra Pradesh */}
                  <TouchableOpacity 
                    style={[styles.stateWideCard, { borderColor: '#fbcfe8', backgroundColor: '#fdf2f8' }]} 
                    activeOpacity={0.8}
                    onPress={() => setSelectedState('Andhra Pradesh')}
                  >
                    <View style={[styles.stateWideIconBox, { backgroundColor: '#db2777' }]}>
                      <Ionicons name="map" size={24} color="white" />
                    </View>
                    <View style={styles.stateWideTextContent}>
                      <Text style={styles.stateWideTitle}>Andhra Pradesh</Text>
                      <Text style={styles.stateWideSub}>Explore 26 Districts</Text>
                    </View>
                    <Ionicons name="chevron-forward" size={20} color="#db2777" />
                  </TouchableOpacity>

                  {/* Telangana */}
                  <TouchableOpacity 
                    style={[styles.stateWideCard, { borderColor: '#ddd6fe', backgroundColor: '#f5f3ff' }]} 
                    activeOpacity={0.8}
                    onPress={() => setSelectedState('Telangana')}
                  >
                    <View style={[styles.stateWideIconBox, { backgroundColor: '#7c3aed' }]}>
                      <Ionicons name="location" size={24} color="white" />
                    </View>
                    <View style={styles.stateWideTextContent}>
                      <Text style={styles.stateWideTitle}>Telangana</Text>
                      <Text style={styles.stateWideSub}>Explore 33 Districts</Text>
                    </View>
                    <Ionicons name="chevron-forward" size={20} color="#7c3aed" />
                  </TouchableOpacity>

                  {/* Bangalore (Direct Select) */}
                  <TouchableOpacity 
                    style={[styles.stateWideCard, { borderColor: '#bbf7d0', backgroundColor: '#f0fdf4' }]} 
                    activeOpacity={0.8}
                    onPress={() => {
                      setSelectedLocation('Bangalore, Karnataka');
                      setFilterModal('');
                    }}
                  >
                    <View style={[styles.stateWideIconBox, { backgroundColor: '#16a34a' }]}>
                      <Ionicons name="business" size={24} color="white" />
                    </View>
                    <View style={styles.stateWideTextContent}>
                      <Text style={styles.stateWideTitle}>Bangalore</Text>
                      <Text style={styles.stateWideSub}>Karnataka (Direct Select)</Text>
                    </View>
                    <Ionicons name="checkmark-circle" size={20} color="#16a34a" />
                  </TouchableOpacity>
                </View>
              </View>
            ) : (
              <>
                {/* Search field if Location Selector is active */}
                {filterModal === 'location' && selectedState !== null && (
                  <View style={styles.modalSearchContainer}>
                    <Ionicons name="search" size={18} color="#94a3b8" style={{ marginRight: 8 }} />
                    <TextInput
                      style={styles.modalSearchInput}
                      placeholder={`Search in ${selectedState}...`}
                      placeholderTextColor="#94a3b8"
                      value={searchDistrictQuery}
                      onChangeText={setSearchDistrictQuery}
                    />
                  </View>
                )}

                <FlatList
                  data={
                    filterModal === 'location' ? (selectedState === 'Andhra Pradesh' ? AP_DISTRICTS : TELANGANA_DISTRICTS).filter(loc => loc.toLowerCase().includes((searchDistrictQuery || '').toLowerCase())) :
                    filterModal === 'category' ? JOB_CATEGORIES :
                    filterModal === 'type' ? JOB_TYPES : EXPERIENCE_RANGES
                  }
                  keyExtractor={(item) => item}
                  renderItem={({ item }) => (
                    <TouchableOpacity 
                      style={[
                        styles.modalItem,
                        (filterModal === 'location' && selectedLocation === item) && styles.selectedModalItem,
                        (filterModal === 'category' && selectedCategoryFilter === item) && styles.selectedModalItem,
                        (filterModal === 'type' && selectedType === item) && styles.selectedModalItem,
                        (filterModal === 'experience' && selectedExperience === item) && styles.selectedModalItem,
                      ]}
                      onPress={() => {
                        if (filterModal === 'location') setSelectedLocation(item);
                        if (filterModal === 'category') setSelectedCategoryFilter(item);
                        if (filterModal === 'type') setSelectedType(item);
                        if (filterModal === 'experience') setSelectedExperience(item);
                        setFilterModal('');
                        setSelectedState(null);
                        setSearchDistrictQuery('');
                      }}
                    >
                      <Text style={[
                        styles.modalItemText,
                        ((filterModal === 'location' && selectedLocation === item) ||
                         (filterModal === 'category' && selectedCategoryFilter === item) ||
                         (filterModal === 'type' && selectedType === item) ||
                         (filterModal === 'experience' && selectedExperience === item)) && styles.selectedModalItemText
                      ]}>{item}</Text>
                      
                      {((filterModal === 'location' && selectedLocation === item) ||
                        (filterModal === 'category' && selectedCategoryFilter === item) ||
                        (filterModal === 'type' && selectedType === item) ||
                        (filterModal === 'experience' && selectedExperience === item)) ? (
                          <Ionicons name="checkmark-circle" size={20} color="#bc36ad" />
                        ) : (
                          <Ionicons name="chevron-forward" size={20} color="#cbd5e1" />
                        )}
                    </TouchableOpacity>
                  )}
                />
              </>
            )}
          </View>
        </View>
      </Modal>

    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderBottomWidth: 0,
    backgroundColor: '#FFFFFF',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#FDF4FF',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 0,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#1E293B',
    letterSpacing: -0.3,
  },
  headerSubtitle: {
    fontSize: 12,
    color: '#bc36ad',
    fontWeight: '700',
    textTransform: 'uppercase',
    marginTop: 2,
  },
  clearFilterBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fee2e2'
  },
  clearFilterText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#ef4444'
  },
  adminInfoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#eff6ff',
    marginHorizontal: 20,
    marginTop: 12,
    marginBottom: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#dbeafe',
  },
  adminInfoText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#1e40af',
    marginLeft: 8,
  },
  searchBarContainer: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 4,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FDF4FF',
    borderWidth: 1,
    borderColor: '#fae8ff',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 38,
  },
  searchIcon: {
    marginRight: 6,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: '#1E293B',
    fontWeight: '600',
    paddingVertical: 0,
    height: '100%',
  },
  clearSearchBtn: {
    padding: 2,
  },
  unifiedFilterContainer: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    zIndex: 10,
  },
  unifiedFilterCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#fae8ff',
    padding: 10,
    shadowColor: '#bc36ad',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 3,
  },
  flatFilterCard: {
    backgroundColor: 'transparent',
    borderWidth: 0,
    shadowColor: 'transparent',
    shadowOpacity: 0,
    shadowRadius: 0,
    elevation: 0,
    padding: 0,
  },
  unifiedBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  unifiedCategoryTag: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FDF4FF',
    borderWidth: 1,
    borderColor: '#fae8ff',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    gap: 4,
  },
  unifiedCategoryTagText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#bc36ad',
    maxWidth: 90,
  },
  segmentedControl: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    borderRadius: 10,
    padding: 2,
    flex: 1,
    justifyContent: 'space-between',
  },
  segmentButton: {
    flex: 1,
    paddingVertical: 6,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
  },
  segmentButtonActive: {
    backgroundColor: '#bc36ad',
    shadowColor: '#bc36ad',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 2,
  },
  segmentText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748b',
  },
  segmentTextActive: {
    color: '#FFFFFF',
  },
  unifiedClearTextBtn: {
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  unifiedClearText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#ef4444',
  },
  pillsContentInline: {
    gap: 8,
    alignItems: 'center',
  },
  filterPillInline: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FDF4FF',
    borderWidth: 1,
    borderColor: '#fae8ff',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    gap: 4,
  },
  activePillInline: {
    backgroundColor: '#bc36ad',
    borderColor: '#bc36ad',
  },
  pillTextInline: {
    fontSize: 11,
    fontWeight: '700',
    color: '#bc36ad',
  },
  activePillTextInline: {
    color: '#FFFFFF',
  },

  listContent: {
    paddingBottom: 40,
  },
  loaderContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  premiumCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 14,
    marginTop: 12,
    marginHorizontal: 12,
    borderWidth: 1,
    borderColor: '#f1f5f9',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.03,
    shadowRadius: 10,
    elevation: 2,
  },
  cardMain: { flexDirection: 'row' },
  cardLogoContainer: { position: 'relative', marginRight: 12 },
  cardLogoInner: {
    width: 48,
    height: 48,
    backgroundColor: '#f8fafc',
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#f1f5f9',
    overflow: 'hidden',
  },
  fullImage: { width: '100%', height: '100%' },
  cardVerifiedBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#bc36ad',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#fff',
  },
  cardInfo: { flex: 1 },
  cardTitleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  cardTitle: { fontSize: 14, fontWeight: '800', color: '#1e293b', flex: 1, marginRight: 8 },
  cardTypeChip: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  cardTypeChipText: { fontSize: 8, fontWeight: '800', color: '#bc36ad', textTransform: 'uppercase' },
  cardCompanyRow: { flexDirection: 'row', alignItems: 'center', marginTop: 2 },
  cardCompany: { fontSize: 12, fontWeight: '600', color: '#64748b', marginRight: 8 },
  cardStatusBadge: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 5 },
  cardStatusText: { fontSize: 8, fontWeight: '800', textTransform: 'uppercase' },
  cardMetaRow: { flexDirection: 'row', alignItems: 'center', marginTop: 6 },
  cardMetaItem: { flexDirection: 'row', alignItems: 'center' },
  cardMetaText: { fontSize: 10, color: '#94a3b8', marginLeft: 4, fontWeight: '600' },
  cardMetaDivider: { width: 3, height: 3, borderRadius: 1.5, backgroundColor: '#cbd5e1', marginHorizontal: 6 },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#f8fafc',
  },
  cardSalaryContainer: { flexDirection: 'column' },
  cardSalaryLabel: { fontSize: 8, fontWeight: '800', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: 0.5 },
  cardSalaryValue: { fontSize: 12, fontWeight: '800', color: '#1e293b', marginTop: 1 },
  cardActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fdf4ff',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
  },
  cardActionText: { fontSize: 10, fontWeight: '800', color: '#bc36ad', marginRight: 3 },

  // Social Media Feed Styles - Government Jobs
  socialMediaFeedCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#f1f5f9',
    marginHorizontal: 16,
    marginBottom: 16,
    padding: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 8,
    elevation: 2,
  },
  socialMediaHeroImage: {
    width: '100%',
    aspectRatio: 1.5,
    borderRadius: 12,
    marginBottom: 12,
  },
  actionButtonsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 4,
  },
  whatsappActionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderRadius: 10,
    gap: 6,
    borderWidth: 1,
  },
  whatsappButtonText: {
    fontSize: 11,
    fontWeight: '700',
  },
  socialMediaJobTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#1E293B',
    marginBottom: 10,
    lineHeight: 22,
  },
  scrollIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
  },
  scrollIndicatorText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#bc36ad',
  },

  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 80,
    paddingHorizontal: 40
  },
  emptyText: {
    fontSize: 14,
    color: '#94A3B8',
    fontWeight: '600',
    marginTop: 15,
    textAlign: 'center',
  },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.65)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: 'white', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, maxHeight: '80%' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 15 },
  modalTitle: { fontSize: 18, fontWeight: '900', color: '#1e293b' },
  modalSearchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 15
  },
  modalSearchInput: { flex: 1, fontSize: 14, color: '#1e293b' },
  modalItem: { paddingVertical: 18, borderBottomWidth: 1, borderBottomColor: '#f8fafc', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  selectedModalItem: { backgroundColor: '#fdf4ff', borderRadius: 8, paddingHorizontal: 10 },
  modalItemText: { fontSize: 15, color: '#334155', fontWeight: '600' },
  selectedModalItemText: { color: '#bc36ad', fontWeight: 'bold' },

  stateSelectionContainer: { paddingVertical: 10 },
  stateHelpText: { fontSize: 14, color: '#64748b', fontWeight: '600', marginBottom: 16 },
  stateCardsColumn: { flexDirection: 'column', gap: 14 },
  stateWideCard: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    padding: 16, 
    borderRadius: 20, 
    borderWidth: 1.5,
  },
  stateWideIconBox: {
    width: 48,
    height: 48,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  stateWideTextContent: { flex: 1 },
  stateWideTitle: { fontSize: 16, fontWeight: '900', color: '#1e293b', marginBottom: 4 },
  stateWideSub: { fontSize: 12, color: '#64748b', fontWeight: '600' },
  
  allLocationsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    backgroundColor: '#f8fafc',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 15,
    gap: 10
  },
  selectedAllLocationsBtn: {
    backgroundColor: '#fdf4ff',
    borderColor: '#bc36ad',
  },
  allLocationsText: {
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
    color: '#334155'
  },
  selectedAllLocationsText: {
    color: '#bc36ad'
  }
});
